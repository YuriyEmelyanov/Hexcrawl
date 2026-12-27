"""Apply the saved per-row judgment to the deterministic candidate order."""
import json
from pathlib import Path
import sys
base=Path(sys.argv[1])
holds=set(json.loads((base/"manual-holds.json").read_text()))
rows=(base/"candidates.ndjson").read_text().splitlines()
if not all(1<=n<=len(rows) for n in holds):
    raise ValueError("A manual hold is outside the actual candidate cohort")
with (base/"kickstarter-offers-decisions.ndjson").open("w") as a,(base/"kickstarter-offers-holds.ndjson").open("w") as h:
    for n,line in enumerate(rows,1):
        if n in holds:
            row=json.loads(line)
            row.update(status="hold",reason="Manual audit held ambiguous, mixed, accessory, or possible alias offer")
            print(json.dumps(row,ensure_ascii=True),file=h)
        else:
            print(line,file=a)
