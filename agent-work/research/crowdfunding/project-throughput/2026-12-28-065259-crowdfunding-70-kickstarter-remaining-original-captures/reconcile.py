"""Reconcile immutable crowdfunding checkpoints with pre-sprint native-ID ledgers."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
from urllib.parse import urlsplit
CROWDFUNDING = Path("agent-work/research/crowdfunding/project-throughput")
FORMATS = ("ks-db", "ks-more", "ks-apr2026", "ks-late", "ks-rewards", "ks-format",
           "ks-profile", "ks-updates", "ks-language")
STOCKED = CROWDFUNDING / "2026-12-23-042424-crowdfunding-stocked-archives/summary.json"
V6 = CROWDFUNDING / "2026-12-26-032910-crowdfunding-60/summary.json"
HOUR = CROWDFUNDING / "2026-12-26-170823-crowdfunding-65/summary.json"
def read(path):
    encoder = gzip.open if path.suffix == ".gz" else open
    with encoder(path, "rt", encoding="utf-8") as file:
        if path.name.removesuffix(".gz").endswith((".ndjson", ".jsonl")):
            return [json.loads(line) for line in file if line.strip()]
        return json.load(file)
def historical_reviewed(repo):
    root = repo / CROWDFUNDING
    seen = {}
    manifest_files = []
    for stem in FORMATS:
        for path in sorted(root.rglob(stem + "-*.tsv.gz")):
            manifest_files.append(path.relative_to(repo).as_posix())
            with gzip.open(path, "rt") as source:
                for offset, line in enumerate(source, 1):
                    native, rule, *_ = line.rstrip().split("\t")
                    if not rule.startswith("U"):
                        seen[("Kickstarter", int(native))] = (
                            path.relative_to(repo).as_posix(), offset, rule)
    path = root / "kickstarter-multilingual-explicit-product/language-ledger.tsv.gz"
    manifest_files.append(path.relative_to(repo).as_posix())
    with gzip.open(path, "rt") as source:
        next(source)
        for offset, line in enumerate(source, 2):
            _, native, rule, _ = line.rstrip().split("\t")
            if rule.startswith("Y:"):
                seen[("Kickstarter", int(native))] = (path.relative_to(repo).as_posix(), offset, rule)
    for path in sorted(root.glob("kickstarter-archived-creator-story*/story*-final.json.gz")):
        manifest_files.append(path.relative_to(repo).as_posix())
        for offset, row in enumerate(read(path), 1):
            rule = row["status"]
            if rule.startswith("W:"):
                seen[("Kickstarter", int(row["native_id"]))] = (path.relative_to(repo).as_posix(), offset, rule)
    manual = root / "published-manual-ks.json"
    manifest_files.append(manual.relative_to(repo).as_posix())
    for i, native in enumerate(read(manual), 1):
        seen[("Kickstarter", int(native))] = (manual.relative_to(repo).as_posix(), i, "M:manual")
    for folder in ("2026-12-23-031605-crowdfunding-wood-continuation",
                   "2026-12-23-042424-crowdfunding-stocked-archives"):
        overlay = root / folder / "run-native-decisions-by-platform.json"
        manifest_files.append(overlay.relative_to(repo).as_posix())
        for offset, raw_key in enumerate(read(overlay)["keys"], 1):
            platform, native = raw_key.split(":", 1)
            key = platform, int(native) if native.isdigit() else native
            seen.setdefault(key, (overlay.relative_to(repo).as_posix(), offset, "immutable_native_overlay"))
    return seen, manifest_files
def checkpoint_chain(repo, end):
    items = []
    visited = set()
    while end != STOCKED:
        if end in visited:
            raise ValueError(f"Cycle in the saved checkpoint chain at {end}")
        visited.add(end)
        report = read(repo / end)
        items.append((end, report))
        end = Path(report.get("previous_checkpoint_ref") or report["baseline_ref"])
    return reversed(items)
def manifest_paths(manifest):
    for key in ("ledger", "ledger_ref", "ledgers", "decision_ref", "decisions_ref", "decision_refs"):
        value = manifest.get(key, [])
        if isinstance(value, str):
            yield value
        elif isinstance(value, list):
            yield from (row["ref"] if isinstance(row, dict) else row for row in value)
def checkpoint_ledgers(repo, summary):
    refs = list(summary.get("decision_refs", []))
    if summary.get("decision_ref"):
        refs.append(summary["decision_ref"])
    for manifest_path in summary.get("batch_refs", []):
        result = read(repo / manifest_path)
        refs.extend(manifest_paths(result))
    return list(dict.fromkeys(refs))
def record_identity(row, path):
    if isinstance(row, dict):
        platform = row.get("platform") or "Kickstarter"
        native = row.get("native_id") or row.get("project_id")
        url = row.get("canonical_url") or row.get("source_url") or row.get("url") or ""
        if native is None:
            raise ValueError(f"No native campaign ID: {row} ({path})")
        return (platform, int(native) if str(native).isdigit() else str(native)), url
    if isinstance(row, list) and str(row[0]).isdigit():
        address = next((value for value in row[1:] if isinstance(value, str) and value.startswith("https://")), "")
        platform = ("Ulule" if "ulule.com/" in address else "Kickstarter")
        return (platform, int(row[0])), address
    raise ValueError(f"Unknown decision format: {row} ({path})")
def route(key, url):
    parts = urlsplit(url).path.strip("/").casefold().split("/")
    if key[0] == "Kickstarter":
        return key[0], "/".join(parts[:3]) if parts[0] == "projects" and len(parts) >= 3 else ""
    if key[0] == "Gamefound":
        if len(parts) > 3 and parts[1] == "projects":
            parts = parts[1:]
        return key[0], "/".join(parts[:3]) if parts[0] == "projects" and len(parts) >= 3 else ""
    return key[0], "/".join(parts)
def replay(repo, end, extra_history=None):
    seen, historical_paths = historical_reviewed(repo)
    if extra_history:
        seen.update(extra_history)
    routes = {}
    seen_before_sprint = len(seen)
    corrections = []
    audit = []
    for checkpoint, report in checkpoint_chain(repo, end):
        counted = Counter()
        repeated = Counter()
        for ref in checkpoint_ledgers(repo, report):
            rows = read(repo / ref)
            if isinstance(rows, dict):
                if "decisions" in rows:
                    rows = rows["decisions"]
                elif "records" in rows:
                    rows = rows["records"]
                elif "rows" in rows:
                    rows = rows["rows"]
                elif "verdicts" in rows:
                    rows = rows["verdicts"]
                elif "native_id" in rows:
                    rows = [rows]
                else:
                    raise ValueError(f"Unknown ledger format {ref}: {list(rows)}")
            for offset, row in enumerate(rows, 1):
                key, url = record_identity(row, ref)
                route_key = route(key, url)
                counted[key[0]] += 1
                existing = seen.get(key) or (routes.get(route_key) if route_key[1] else None)
                if existing:
                    repeated[key[0]] += 1
                    seen.setdefault(key, existing)
                    corrections.append({"platform": key[0], "native_id": key[1],
                                        "canonical_url": url, "later_checkpoint": checkpoint.as_posix(),
                                        "later_ref": ref, "later_row": offset,
                                        "first_ref": existing[0], "first_row": existing[1],
                                        "first_rule": existing[2]})
                else:
                    seen[key] = (ref, offset, "checkpoint_decision")
                    if route_key[1]:
                        routes[route_key] = seen[key]
        stated = int(report["project_throughput"]["new_reviewed_unique"])
        audit.append({"ref": checkpoint.as_posix(), "published_new": stated,
                      "read_rows": dict(counted), "duplicates": dict(repeated),
                      "difference_stated_minus_rows": stated - sum(counted.values())})
    return {"historical_paths": historical_paths, "historical_unique_ids": seen_before_sprint,
            "audit": audit, "corrections": corrections}, seen
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("end_checkpoint", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result, _ = replay(args.repo, args.end_checkpoint)
    corrections = result.pop("corrections")
    result["repeated_by_platform"] = dict(Counter(r["platform"] for r in corrections))
    result["corrections_ref"] = "count-corrections.ndjson"
    for r in result["audit"]:
        if r["duplicates"] or r["difference_stated_minus_rows"]:
            print(r)
    print(result["historical_unique_ids"], result["repeated_by_platform"])
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "coverage-reconciliation.json").write_text(json.dumps(result, indent=2) + "\n")
    with (args.output / "count-corrections.ndjson").open("w") as file:
        for row in corrections:
            print(json.dumps(row, ensure_ascii=False), file=file)
if __name__ == "__main__":
    main()
