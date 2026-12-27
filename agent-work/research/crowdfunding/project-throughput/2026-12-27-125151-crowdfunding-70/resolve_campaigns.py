"""Join verified contextual dispositions to the original native funding phases."""
import json
from pathlib import Path
import sys

w=Path(sys.argv[1])
dispositions=json.loads((w/"verified-campaign-scope.json").read_text())
found=[]
with (w/"kickstarter-regional-decisions.ndjson").open("w") as out:
    for row in json.loads((w/"campaign-counts.json").read_text()):
        key=str(row["native_id"])
        if key not in dispositions:
            continue
        scope=dispositions[key]
        row.update(archive_gross_sponsorships=row.pop("gross_sponsorships"),**scope)
        row["status"]=scope["disposition"]
        row["rule"]=scope["classification"]
        row["gross_sponsorships"]=scope["confirmed_gross_sponsorships"]
        print(json.dumps(row,ensure_ascii=False),file=out)
        found.append(row)
assert len(found)==len(dispositions)
additional=json.loads((w/"other-publisher-checks.json").read_text())
(w/"material-checks.json").write_text(json.dumps(found+additional,ensure_ascii=False,indent=2)+"\n")
