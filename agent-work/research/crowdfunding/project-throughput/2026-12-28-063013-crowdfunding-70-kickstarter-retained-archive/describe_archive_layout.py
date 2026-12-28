"""Summarize how many original pages still carry usable creator text by capture year."""
import json
from collections import defaultdict, Counter
from pathlib import Path
import sys

p = Path(sys.argv[1])
years = defaultdict(Counter)
seen = set()
for line in (p / "retrieved-results.ndjson").open():
    if not line.endswith("\n"):
        continue
    row = json.loads(line)
    seen.add((row["original_url"], row["capture"]))
    year = years[row["capture"][:4]]
    year["archive_attempts"] += 1
    year["campaign_native_id"] += bool(row.get("native_id"))
    year["creator_story_present"] += bool(row.get("story"))
    year["creator_story_at_least_200_characters"] += len(row.get("story", "")) >= 200
    year["native_pledge_descriptions_present"] += bool(row.get("rewards"))
    if row.get("error"):
        year["archive_or_validation_error"] += 1
for row in map(json.loads, (p / "archive-queue.ndjson").open()):
    if (row["original_url"], row["capture"]) not in seen:
        years[row["capture"][:4]]["unattempted"] += 1
(p / "archive-layout-yield.json").write_text(json.dumps(dict(sorted(years.items())), indent=2) + "\n")
