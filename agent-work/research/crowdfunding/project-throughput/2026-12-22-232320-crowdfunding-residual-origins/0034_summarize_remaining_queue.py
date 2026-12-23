"""Recount the pinned-extract candidate queue after replaying accepted native IDs."""
from collections import Counter
import hashlib
import json
from pathlib import Path

directory = Path(__file__).parent
overlay = set(json.loads((directory / "r5-throughput-exact-known-for-next.json").read_text()))
archive_measurement = json.loads((directory / "r5-kickstarter-next-cache-summary.json").read_text())
raw_queue = directory / "r5-kickstarter-next-cache-keys.jsonl"
counts = Counter()
removed = Counter()
source_counts = Counter()
checksum = hashlib.sha256()
first = None
for line in raw_queue.open("rb"):
    row = json.loads(line)
    launch_year, native_id, _, _, _, source_group, _ = row
    if native_id in overlay:
        removed[launch_year] += 1
        continue
    if first is None:
        first = row
    counts[launch_year] += 1
    source_counts[launch_year, source_group] += 1
    checksum.update(line)
by_source = {}
for (year, source_group), count in sorted(source_counts.items()):
    by_source.setdefault(year, {})[source_group] = count
result = {
    "source_input_rows": sum(counts.values()),
    "source_input_rows_2010_2018": sum(count for year, count in counts.items() if year <= 2018),
    "source_input_rows_by_utc_launch_year": dict(sorted(counts.items())),
    "source_input_rows_by_year_and_source_group": by_source,
    "decided_ids_filtered_after_queue_measurement_by_year": dict(sorted(removed.items())),
    "filtered_source_keys_sha256": checksum.hexdigest(),
    "first_source_row": first,
    "first_scheduled_scope": "2010–2018, subcohort identified by original source member and line",
    "reconstruction": archive_measurement,
    "selection": "Generate the date+native-route candidate queue from the cached public sources with 0007_kickstarter_remaining_cache.py. Replay signed prior/current decision ledgers, remove their exact platform + native keys, then apply this recount. Preserve unresolved records and avoid duplicate research by reusing their recorded evidence until new source detail is available.",
    "comparison": "Largest immediately usable measured text pool. This count includes candidates whose excerpts may prove insufficient. Independently accessible Ulule text remains eligible."
}
(directory / "r5-next-queue-verified.json").write_text(json.dumps(result, ensure_ascii=False))
print(result["source_input_rows"], result["source_input_rows_2010_2018"])
