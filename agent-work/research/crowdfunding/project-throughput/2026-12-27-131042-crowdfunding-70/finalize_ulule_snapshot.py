"""Freeze a sequential chunk of the Ulule official-body stream and its cursor."""
from collections import Counter
import json
from pathlib import Path
import sys

source,out,initial = map(Path,sys.argv[1:4])
start=int(sys.argv[4])
limit=int(sys.argv[5])
skip={
    row["native_id"] for filename in (
        "ulule-full-text-decisions.ndjson","ulule-live-venue-decisions.ndjson")
    for row in map(json.loads,(initial/filename).open())
}
skip.update(row["native_id"] for row in map(json.loads,(out/"ulule-manual-purpose-decisions.ndjson").open()))
summary=Counter()
last_pos=start
with (out/"ulule-requested-snapshot.ndjson").open("w") as archive, (out/"ulule-evaluable-snapshot.ndjson").open("w") as candidates:
    for position,line in enumerate(source.open(),1):
        if position<=start:
            continue
        if position>limit:
            break
        row=json.loads(line)
        last_pos=position
        archive.write(line)
        if row["native_id"] not in skip:
            candidates.write(line)
        else:
            summary["same_native_as_explicit_manual_decision"]+=1
        summary[row["status"]]+=1
(out/"ulule-requests-processed.json").write_text(json.dumps({
    "first_position":start+1, "last_position":last_pos,
    "observations":dict(summary),
},ensure_ascii=False,indent=2)+"\n")
