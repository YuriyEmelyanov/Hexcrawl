"""Hold shorthand evidence unless it identifies the same main product in the original reward."""
from collections import Counter
import json
from pathlib import Path
import sys
from original_product_identity import select

p=Path(sys.argv[1])
file=p/"kickstarter-bulk-decisions.ndjson"
old=[json.loads(line) for line in file.open()]
matches={row["native_id"] for row in old if row["rule"]=="original_exact_consumer_product_promise"}
new={}
for archive in p.glob("original-warcs-*.ndjson"):
    for row in map(json.loads,archive.open()):
        if row.get("native_id") in matches:
            updated=select(row)
            if updated:
                new[row["native_id"]]=updated
accepted=[]
held=[]
for row in old:
    native=row["native_id"]
    if native not in matches:
        accepted.append(row)
    elif native in new:
        accepted.append({**row,**new[native]})
    else:
        held.append({**row,"verdict":"held","reason":"Physical witness and actual funded product not demonstrated to align independently in the launch and reward."})
with file.open("w") as stream:
    for row in accepted:
        print(json.dumps(row,ensure_ascii=False),file=stream)
with (p/"kickstarter-bulk-open-holds.ndjson").open("a") as stream:
    for row in held:
        print(json.dumps(row,ensure_ascii=False),file=stream)
audit=json.loads((p/"bulk-screen-audit.json").read_text())
audit.update(decisions=len(accepted),holds=audit["holds"]+len(held),
             rules=dict(Counter(r["rule"] for r in accepted)),strict_held_product_identity=len(held))
allow={r["native_id"]:r for r in accepted}
audit["samples"]={k:[allow[row["native_id"]] for row in v if row["native_id"] in allow]
                  for k,v in audit["samples"].items()}
(p/"bulk-screen-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print({"verified_before_native_replay":len(accepted),"held_on_exact_main_product":len(held)})
