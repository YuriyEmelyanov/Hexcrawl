"""Join dated Kickstarter archive rows to release and scope checks."""
import json
from pathlib import Path
import sys

home=Path(sys.argv[1])
checks=json.loads((home/"material-checks.json").read_text())
for row in json.loads((home/"creator-native.json").read_text()):
    result=checks[str(row["native_id"])]
    assert row["backer_count"] == result["gross_sponsorships"]
    row.update(status="reviewed",rule=result["classification"],
               scope=result["disposition"],scope_source=result["scope_source"])
    print(json.dumps(row,ensure_ascii=True))
