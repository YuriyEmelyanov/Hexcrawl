"""Write native decisions and record any audited exception by row."""
import json
from pathlib import Path
p=Path(__file__).parent
a=json.loads((p/"ks-audit.json").read_text())
with (p/"kickstarter-decisions.ndjson").open("w") as out, (p/"kickstarter-holds.ndjson").open("w") as hold:
    for j,line in enumerate((p/"ks-candidates.ndjson").open(),1):
        row=json.loads(line)
        if str(j) in a["held"]:
            print(json.dumps({**row,"status":"withheld","reason":a["held"][str(j)]},ensure_ascii=False),file=hold)
        else:
            print(json.dumps({**row,"status":"exclude_out_of_scope","rule":a["precise_reason"].get(str(j),row["rule"])},ensure_ascii=False),file=out)
