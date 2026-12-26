"""Apply documented creator rulings to original archived Gamefound records."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
judgments=json.loads((folder/"gamefound-review.json").read_text())
applied=set()
with (folder/"gamefound-stock.ndjson").open() as archived,(folder/"gamefound-decisions.ndjson").open("w") as verified:
    for row in map(json.loads,archived):
        key=str(row["native_id"])
        if key not in judgments:
            continue
        reason,sources=judgments[key]
        applied.add(key)
        print(json.dumps({**row,"status":"excluded_confirmed_nonregional_scope","rule":reason,"format_evidence":sources},ensure_ascii=False),file=verified)
absent=set(judgments)-applied
print(json.dumps({"selected":len(applied),"already_covered_or_archive_guarded":sorted(absent)}))
