"""Find archived, explicitly unreviewed Ulule cards eligible for further source work."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit

import reconcile


def norm(text):
    return " ".join(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", text or "").casefold()))


def read_ndjson(path):
    if path.exists():
        with path.open() as file:
            yield from map(json.loads, file)


def find_records(value):
    if isinstance(value, list):
        for part in value:
            yield from find_records(part)
    elif isinstance(value, dict):
        if "native_id" in value and value.get("platform") == "Ulule":
            yield value
        else:
            for part in value.values():
                yield from find_records(part)


def main():
    repo, checkpoint, out, *already_fetched = map(Path, sys.argv[1:])
    scope = repo / "agent-work/research/crowdfunding"
    root = scope / "project-throughput"
    prior = {row["native_id"] for path in already_fetched for row in read_ndjson(path)}
    _, credited = reconcile.replay(repo, checkpoint)
    seen = defaultdict(set)
    route_ids = defaultdict(set)
    pitch_ids = defaultdict(set)
    pairs = defaultdict(set)
    offers = {}
    archived_paths = sorted(scope.rglob("*ulule*offsets*.json.gz"))
    for source in archived_paths:
        with gzip.open(source, "rt") as file:
            pages = json.load(file)
        for page in pages if isinstance(pages, list) else [pages]:
            for row in page.get("projects", []):
                native, day, slug, url = (row.get(k) for k in ("id", "date_start", "slug", "absolute_url"))
                if not (isinstance(native, int) and day and "2010-01-01" <= day[:10] < "2026-12-04"
                        and slug and url and row.get("finished") is True
                        and urlsplit(url).path.strip("/") == slug):
                    continue
                seen[native].add((day[:10], slug))
                route_ids[slug].add(native)
                lang = row.get("lang") or "fr"
                name = row.get("name_" + lang) or row.get("title") or row.get("name_fr") or ""
                pitch = row.get("subtitle_" + lang) or row.get("subtitle") or row.get("subtitle_fr") or ""
                name_norm, pitch_norm = norm(name), norm(pitch)
                if name_norm and pitch_norm:
                    pairs[(name_norm, pitch_norm)].add(native)
                if len(pitch_norm.split()) >= 6:
                    pitch_ids[pitch_norm].add(native)
                old = offers.get(native)
                if not old or len(pitch) > len(old["pitch"]):
                    offers[native] = {"platform": "Ulule", "native_id": native,
                                      "launch_utc": day, "canonical_url": url, "title": name,
                                      "pitch": pitch, "archive": source.relative_to(repo).as_posix(),
                                      "offset": page.get("meta", {}).get("offset"), "slug": slug}
    alias_holds = {native for group in (route_ids, pitch_ids, pairs)
                   for ids in group.values() if len(ids) > 1 for native in ids}
    historic_holds = defaultdict(set)
    historic_credit = set()
    for path in sorted(root.rglob("*ulule*unresolved*.json")):
        try:
            records = find_records(json.loads(path.read_text()))
            for row in records:
                if row.get("status", "").casefold() not in ("held", "withheld", "unresolved", "deferred", "pending"):
                    continue
                native = row["native_id"]
                if not isinstance(native, int) or not row.get("reason"):
                    continue
                historic_holds[native].add(path.relative_to(repo).as_posix())
        except json.JSONDecodeError:
            continue
    compact_reasons = {
        "creator_text_does_not_identify_exact_funded_offer",
        "abbreviated_or_missing_creator_pitch",
        "original_funded_deliverable_not_established",
        "insufficient_creator_pitch",
        "needs_original_campaign_detail",
    }
    for path in sorted(root.rglob("*ulule*pending*.json.gz")):
        with gzip.open(path, "rt") as file:
            table = json.load(file)
        if not isinstance(table, dict):
            continue
        fields = table.get("fields", [])
        if "native_id" not in fields or "reason" not in fields:
            continue
        native_col, reason_col = (fields.index(k) for k in ("native_id", "reason"))
        for row in table.get("rows", []):
            if isinstance(row, list) and isinstance(row[native_col], int) and row[reason_col] in compact_reasons:
                historic_holds[row[native_col]].add(path.relative_to(repo).as_posix())
    for path in sorted(root.rglob("*decisions.json")):
        try:
            for row in find_records(json.loads(path.read_text())):
                if row.get("status", "").casefold() not in ("held", "withheld", "unresolved", "deferred", "pending"):
                    historic_credit.add(str(row["native_id"]))
        except json.JSONDecodeError:
            continue
    counters = Counter({"archive_ids": len(seen), "explicit_prior_holds": len(historic_holds),
                        "historical_ulule_json_decision_ids": len(historic_credit)})
    candidates = []
    for native, refs in historic_holds.items():
        if ("Ulule", native) in credited or str(native) in historic_credit:
            counters["already_credited"] += 1
        elif native in prior:
            counters["already_retrieved"] += 1
        elif native not in offers or len(seen[native]) != 1 or native in alias_holds:
            counters["ambiguous_or_no_dated_archive"] += 1
        else:
            candidates.append(dict(offers[native], earlier_hold_refs=sorted(refs)))
    candidates.sort(key=lambda row: row["native_id"])
    with (out / "ulule-held-queue.ndjson").open("w") as file:
        for index, row in enumerate(candidates, 1):
            file.write(json.dumps(dict(row, queue_position=index), ensure_ascii=False) + "\n")
    counters["eligible"] = len(candidates)
    (out / "ulule-queue-inventory.json").write_text(json.dumps(counters, indent=2) + "\n")
    print(counters)


if __name__ == "__main__":
    main()
