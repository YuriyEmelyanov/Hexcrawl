"""Reproduce the 2025–26 keyed Kickstarter population additions and alias controls."""
from collections import Counter
import csv
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import sys
import zipfile

from reconcile import route

repo, work, april, december = map(Path, sys.argv[1:5])
checkpoint_dir = sys.argv[5]
additions = [Path(p) for p in sys.argv[6:]]
root = repo / "agent-work/research/crowdfunding/project-throughput"
ref_root = root.relative_to(repo)

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

original = read(root / "2026-12-20-172507-launch-summary.json")
cutoff = datetime.fromisoformat(original["source_scope"]["period_end_exclusive_utc"])
cut = {
    x["native_id"]
    for x in read(root / "original-2026-cutoff-reconciliation/manifest.json")["exclude_from_all_sprint_counts"]
}
prior = {
    y: {
        int(line.split("\t", 1)[0])
        for path in root.rglob(f"ks-*-{y}.tsv.gz")
        for line in gzip.open(path, "rt", encoding="utf-8")
    } - cut
    for y in (2025, 2026)
}
for y, keys in prior.items():
    assert len(keys) == original["kickstarter"]["years"][str(y)]["observed_unique"]
prior_add = root / "2026-12-25-082912-crowdfunding-60/known-launches-kickstarter-2025.ndjson"
early_additions = list(map(json.loads, prior_add.open(encoding="utf-8")))
assert len(early_additions) == 81 and not prior[2025].intersection(row["native_id"] for row in early_additions)
prior[2025].update(row["native_id"] for row in early_additions)
prior_ids = prior[2025] | prior[2026]

original_routes = {}
original_dates = {}
route_conflict = set()
id_conflict = set()
candidates = {}
states = {"successful", "failed", "canceled", "cancelled", "suspended", "live", "purged"}
def original_route(native, url):
    return route(("Kickstarter", native), url)[1]

def observe(native, stamp, url):
    key = original_route(native, url)
    if not key:
        return
    if original_routes.setdefault(key, native) != native:
        route_conflict.add(key)
    if stamp and original_dates.setdefault(native, (stamp[:10], key)) != (stamp[:10], key):
        id_conflict.add(native)

def kickoff(raw):
    if str(raw).isdigit():
        return datetime.fromtimestamp(int(raw), timezone.utc)
    value = str(raw or "")
    if value.endswith(" UTC"):
        return datetime.fromisoformat(value[:-4]).replace(tzinfo=timezone.utc)
    return None

with zipfile.ZipFile(april) as archive, archive.open(archive.namelist()[0]) as raw:
    for row in csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig")):
        if row["project_url"] and row["id"].isdigit():
            launched = kickoff(row["launched_at"])
            observe(int(row["id"]), launched.isoformat() if launched else "", row["project_url"])

for item in early_additions:
    observe(item["native_id"], item["launch_utc"], item["canonical_url"])

for source in [december, *additions]:
    with gzip.open(source, "rt", encoding="utf-8") as file:
        for location, line in enumerate(file, 1):
            packet = json.loads(line)
            rec = packet.get("data", packet)
            if not isinstance(rec, dict):
                continue
            for index, row in enumerate(rec.get("projects") or [rec]):
                canonical = ((row.get("urls") or {}).get("web") or {}).get("project") or ""
                nid = row.get("id")
                if not str(nid).isdigit() or not original_route(nid, canonical):
                    continue
                try:
                    native = int(nid)
                    date = kickoff(row.get("launched_at"))
                except (ValueError, TypeError, OSError, OverflowError):
                    continue
                if not date:
                    continue
                stamp = date.isoformat()
                observe(native, stamp, canonical)
                if (source == december or native in prior_ids or date.year not in prior
                    or date >= cutoff or row.get("state") not in states
                    or not str(row.get("name") or "").strip()):
                    continue
                candidates.setdefault(native, {
                    "platform": "Kickstarter", "native_id": native, "canonical_url": canonical,
                    "title": row["name"], "launch_utc": stamp, "state": row["state"],
                    "source_capture": source.name, "source_line": location,
                    "source_row_in_line": index,
                })

counts = Counter()
held = Counter()
admitted = []
for native, row in candidates.items():
    if native in id_conflict or original_route(native, row["canonical_url"]) in route_conflict:
        held["multiple_routes_or_launch_days"] += 1
        continue
    year = int(row["launch_utc"][:4])
    counts[year] += 1
    admitted.append(row)
assert len(admitted) == sum(counts.values())
previous = 694819
files = []
for i in range(0, len(admitted), 300):
    name = f"kickstarter-native-population-{i}.json.gz"
    part = json.dumps(admitted[i:i+300], ensure_ascii=True).encode()
    (work / name).write_bytes(gzip.compress(part, mtime=0))
    files.append(checkpoint_dir + "/" + name)
report = {
    "scope": "The original in-scope 2025 and 2026 launch cohorts, all outcomes, using deduplicated native origin and canonical route. Dates use the saved exclusive UTC boundary.",
    "adjustment": len(admitted), "adds_reviewed_verdicts": 0,
    "platforms": {
        "Kickstarter": {
            "previous_minimum": previous,
            "new_minimum": previous + len(admitted),
            "by_launch_year": counts,
            "old_keyed_baseline_by_year": {y: len(keys) for y, keys in prior.items()},
            "source_refs": [
                (ref_root / "2026-12-20-172507-launch-summary.json").as_posix(),
                prior_add.relative_to(repo).as_posix(),
            ],
            "added_native_ledger_refs": files,
            "comparison": "The four original keyed archive ledgers for each year reproduce the published annual totals exactly after removing the frozen post-cutoff IDs. The 81 previously credited 2025 additional launches are deduplicated. New rows must have an original campaign date and original campaign route, and must have no conflicting ID, route or day across April/December/source captures.",
        },
    },
    "holds": held,
    "input_snapshots": [read(src.with_suffix(".meta.json")) for src in [december, *additions]],
}
(work / "population-update.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
