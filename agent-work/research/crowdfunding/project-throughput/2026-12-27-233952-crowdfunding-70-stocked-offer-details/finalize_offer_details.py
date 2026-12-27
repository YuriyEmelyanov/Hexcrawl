"""Apply the documented source review to the positive screening output."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
qa=json.loads((folder/"scope-qa.json").read_text())
held=qa["manual_holds"]
changes=qa["method_corrections"]
with (folder/"kickstarter-offer-detail-provisional.ndjson").open() as source, (
        folder/"kickstarter-offer-detail-decisions.ndjson").open("w") as out, (
        folder/"kickstarter-offer-detail-holds.ndjson").open("a") as pending:
    for row in map(json.loads,source):
        key=str(row["native_id"])
        if key in held:
            print(json.dumps({**row,"reason":held[key]},ensure_ascii=False),file=pending)
            continue
        row.update(changes.get(key,{}))
        print(json.dumps(row,ensure_ascii=False),file=out)
