"""Reproduce the exact committed Ulule scope from its parent checkpoint and prior API exclusions."""
import gzip
import json
from pathlib import Path

root = Path(__file__).parent
prior = root.parent / "batch73"
prior_open = set(json.loads((prior / "next-frontier.json").read_text()))
exclusions = set(json.loads((root / "previous-request-exclusions.json").read_text()))
assert exclusions <= prior_open
eligible = prior_open - exclusions
rows = [r for r in map(json.loads, gzip.open(prior / "population-rebuilt.ndjson.gz", "rt")) if r["native_id"] in eligible]
assert len(rows) == len(eligible) == 6639
rows.sort(key=lambda row: row["launch_utc"], reverse=True)
original_order = {
    k: i for i, k in enumerate(json.loads((prior / "next-frontier.json").read_text()), 1)
}
for row in rows:
    row["queue_position"] = original_order[row["native_id"]]
rows.sort(key=lambda row: row["queue_position"])
(root / "inventory.json").write_text(json.dumps(rows, ensure_ascii=False) + "\n")
with gzip.open(root / "frontier-protected.ndjson.gz", "wt") as stream:
    for row in rows:
        stream.write(json.dumps(row, ensure_ascii=False) + "\n")
