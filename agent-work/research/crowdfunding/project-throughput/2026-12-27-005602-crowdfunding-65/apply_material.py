"""Write source-based verdicts from the reserved platform slices."""
import json
from pathlib import Path

w=Path(__file__).parent
records=json.loads((w/'material-checks.json').read_text())
for platform,prefix,file in [("Kickstarter","kickstarter","kickstarter-profile-holds.ndjson"),
                             ("Ulule","ulule","ulule-holds.ndjson")]:
    checks={r["native_id"]:r for r in records if r["platform"]==platform and r["disposition"].startswith("excluded_")}
    remaining=[]
    with (w/f"{prefix}-source-decisions.ndjson").open("w") as new:
        for line in (w/file).open():
            r=json.loads(line)
            if r["native_id"] not in checks:
                remaining.append(line)
                continue
            c=checks.pop(r["native_id"])
            del r["reason"]
            r.update(status=c["disposition"],rule=c["reason"],sources=c["sources"])
            print(json.dumps(r,ensure_ascii=False),file=new)
    assert not checks, checks
    (w/file).write_text(''.join(remaining))
