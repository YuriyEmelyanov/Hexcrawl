"""Apply the new reward evidence rule to open snapshots from both Kickstarter queues."""
import json
from pathlib import Path
import sys

from warc_delivery_evidence import verdict

stage=Path(sys.argv[1])
first=stage.parent/"next11"
decided={row["native_id"] for source in (first,stage)
         for p in (source/"kickstarter-original-story-decisions.ndjson",
                   source/"kickstarter-verified-scope-decisions.ndjson") if p.exists()
         for row in map(json.loads,p.open())}
for row in map(json.loads,(stage/"full-source.ndjson").open()):
    if not row.get("reason"):
        decided.add(row["native_id"])
all_covered=set(decided)
counts={"new_queue":0,"earlier_open":0}
with (stage/"kickstarter-original-delivery-decisions.ndjson").open("w") as stream:
    for source,label,completed in (
        (stage/"full-source.ndjson","new_queue",{row["native_id"] for row in
                                                  map(json.loads,(stage/"kickstarter-original-story-decisions.ndjson").open())}),
        (first/"full-source.ndjson","earlier_open",all_covered),
    ):
        for row in map(json.loads,source.open()):
            if row["native_id"] in completed:
                continue
            if decision:=verdict(row):
                counts[label]+=1
                print(json.dumps(decision,ensure_ascii=False),file=stream)
(stage/"delivery-stage-audit.json").write_text(json.dumps(counts,indent=2)+"\n")
