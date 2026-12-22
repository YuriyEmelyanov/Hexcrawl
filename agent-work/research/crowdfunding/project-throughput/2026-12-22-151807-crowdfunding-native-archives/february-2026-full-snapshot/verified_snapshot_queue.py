"""Verify the full pinned snapshot and recover a deduplicated open queue."""
import csv
from collections import Counter, defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import sys

root = Path(__file__).parent
work = root.parent
sys.path.insert(0, str(work / "0819-planeta"))
from review_feb2026_native_snapshot import original_rows
from review_join import normalize
from review_new_native_snapshots import load_registry


def main(decisions_path, outdir):
    decisions = json.loads(decisions_path.read_text())
    added_ids = {row["native_id"] for row in decisions if row["platform"] == "Kickstarter"}
    registry, historic_routes = load_registry([
        root / "verified-1323-baseline-ids.json",
        work / "1123/final-run-ids-2847.json",
        work / "1123/new-ks-known.json",
        work / "0819-planeta/0924-csv-exclude-ids.json",
        work / "0924-bulk/active-run-closed.json",
    ])
    historic_aliases = json.loads((work / "dedup-source/x4.json").read_text())
    historic_names = {normalize(row.get("title", "")) for row in historic_aliases.values()}
    historic_slugs = {path.rsplit("/", 1)[-1].lower() for path in historic_routes}
    sources = {}
    verified = {}
    errors = {}
    for path, count, sha in json.loads((root / "dacobri-tree.json").read_text()):
        filename = Path(path).name
        local = root / filename
        if not local.is_file():
            errors[filename] = "missing"
            continue
        raw = local.read_bytes()
        observed = hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest()
        if len(raw) != count or observed != sha:
            errors[filename] = "size_or_original_object_mismatch"
            continue
        sources[filename] = local
        verified[filename] = dict(path=path, bytes=count, blob_sha=sha)

    stats = Counter()
    native = {}
    route_ids = defaultdict(set)
    conflicts = set()
    unresolved = {}
    per_year = defaultdict(Counter)
    for record in original_rows({}, list(sources.values()), stats):
        project, title, stamp, _, _, url, pitch, source, line = record
        key = (normalize(title), stamp, url)
        if project in native and key != native[project]:
            conflicts.add(project)
        native.setdefault(project, key)
        route_ids[url].add(project)
        previous = unresolved.get(project)
        if previous is None or len(pitch) > previous[-1]:
            unresolved[project] = [project, stamp.year, source.rsplit("/", 1)[-1], line, len(pitch)]

    evidence = {}
    for project, (title, date, canonical) in native.items():
        metrics = per_year[date.year]
        metrics["unique_currently_archived"] += 1
        if project in registry or project in added_ids:
            status = "resolved_current" if project in added_ids else "resolved_before_run"
            if project in conflicts or len(route_ids[canonical]) > 1:
                metrics["resolved_with_observed_other_archive_identity"] += 1
        else:
            if project in conflicts or len(route_ids[canonical]) > 1:
                status = "unresolved_identity_or_launch_conflict"
            elif title in historic_names or canonical.rsplit("/", 1)[-1].lower() in historic_slugs:
                status = "unresolved_possible_legacy_alias"
            elif unresolved[project][-1] < 29:
                status = "unresolved_short_or_empty_author_pitch"
            else:
                status = "unresolved_requires_clearer_product_evidence"
            evidence[project] = unresolved[project]+[status]
        metrics[status] += 1

    outdir.mkdir(parents=True, exist_ok=True)
    metadata = {
        "pinned_source_commit":"f16521784bbfde2a1ef6c947e4a2c833cc55ec6a",
        "verified_shards":verified, "transfer_errors":errors,
        "scan_statistics":stats, "by_launch_year":per_year,
        "unique_archived_in_agreed_period":len(native),
        "unresolved_unique":len(evidence),
        "unresolved_by_reason":Counter(row[-1] for row in evidence.values()),
        "resolved_unique":len(native)-len(evidence),
        "pending_record_fields":["native_id","utc_year","archive_file","physical_csv_line","creator_pitch_character_count","reason"],
        "interpretation":"An archive is a set of discovered launches. This count cannot supply the entire nine-platform denominator. An unresolved ID is a cursor."
    }
    (outdir / "summary.json").write_text(json.dumps(metadata, ensure_ascii=False))
    for year in sorted(per_year):
        rows = [r for r in evidence.values() if r[1] == year]
        payload = json.dumps(sorted(rows), separators=(",", ":"), ensure_ascii=False).encode()
        (outdir / f"pending-{year}.json.gz").write_bytes(gzip.compress(payload, mtime=0))
    print(len(verified), stats, len(native), len(evidence), metadata["unresolved_by_reason"])


if __name__ == "__main__":
    csv.field_size_limit(3 * 1024 * 1024)
    main(Path(sys.argv[1]), Path(sys.argv[2]))
