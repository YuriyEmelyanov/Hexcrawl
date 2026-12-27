"""Move adjudicated held Kickstarter records to the sourced decisions."""
import json
from pathlib import Path

w=Path(__file__).parent
checks={r["native_id"]:r for r in json.loads((w/'material-checks.json').read_text()) if r['disposition'].startswith('excluded_')}
remaining=[]
with (w/'kickstarter-source-decisions.ndjson').open('w') as new:
    for line in (w/'kickstarter-early-holds.ndjson').open():
        r=json.loads(line)
        if r["native_id"] in checks:
            c=checks.pop(r["native_id"])
            del r["reason"]
            r.update(status=c["disposition"],rule=c["reason"],sources=c["sources"])
            print(json.dumps(r,ensure_ascii=False),file=new)
        else:
            remaining.append(line)
    assert not checks, checks
(w/'kickstarter-early-holds.ndjson').write_text(''.join(remaining))
