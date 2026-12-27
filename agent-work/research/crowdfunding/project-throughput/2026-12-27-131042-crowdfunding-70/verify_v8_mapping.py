"""Check sponsorship evidence integrity against the frozen v7 campaign inputs."""
import json
from pathlib import Path
import sys

corpus,stage4,stage7=map(Path,sys.argv[1:4])
v6=json.loads((corpus/"final-2026-12-26-v6-gross/inputs.json").read_text())
v7=json.loads((corpus/"final-2026-12-27-v7-65/evidence.json").read_text())
mapped=json.loads((stage7/"v8-evidence-mapping.json").read_text())
previous={c["key"] for s in v6["core_signals"]+v7["core_additions"] for c in s["campaigns"]}
previous.update(c["key"] for s in v6["formats"]+v7["ready_formats"] for c in s.get("campaigns",[s]))
previous.add(v7["develop"]["key"])
facts={
    row["platform"]+":"+str(row["native_id"]):row
    for folder in (stage4,stage7)
    for row in json.loads((folder/"material-checks.json").read_text())
    if str(row.get("status",row.get("disposition",""))).startswith("included")
}
mapped_keys=set()
for entry in mapped["scenario_mapping"]:
    assert entry["key"] not in previous, entry["key"]
    assert entry["key"] not in mapped_keys, entry["key"]
    assert facts[entry["key"]]["gross_sponsorships"]==entry["gross"], entry["key"]
    mapped_keys.add(entry["key"])
assert mapped["status"]=="awaiting_70_percent_known_coverage"
print(json.dumps({"frozen_v7_unique_inputs":len(previous),"new_unique_candidate_inputs":len(mapped_keys),"overlap":len(previous & mapped_keys)},ensure_ascii=False))
