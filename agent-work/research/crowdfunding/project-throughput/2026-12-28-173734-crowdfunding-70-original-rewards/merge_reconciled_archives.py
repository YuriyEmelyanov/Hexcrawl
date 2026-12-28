"""Preserve the completed source comparison and a new exact archive continuation."""
from hashlib import file_digest
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
active=folder/"compare-untouched"
following=folder/"continuation-prep"/"compare-untouched"
initial=json.loads((active/"fresh-routing-audit.json").read_text())
initial_join=json.loads((active/"primary-stock-route-audit.json").read_text())
added=json.loads((following/"fresh-routing-audit.json").read_text())
added_join=json.loads((following/"primary-stock-route-audit.json").read_text())
with (active/"overlap-cursor.ndjson").open("rb") as s:
    prior_hash=file_digest(s,"sha256").hexdigest()
prior_lookup=json.loads((active/"stock-route-crosswalk.json").read_text())
added_lookup=json.loads((following/"stock-route-crosswalk.json").read_text())
# The first comparison remains available to replay the positions already appended.
initial["native_catalog_join"]=initial_join
initial["pre_continuation_route_list_sha256"]=prior_hash
initial["later_preselection_comparison"]=added
(folder/"source-comparison-history.json").write_text(json.dumps(initial,ensure_ascii=False,indent=2)+"\n")
prior={}
for directory in (active,following):
    for row in map(json.loads,(directory/"overlap-cursor.ndjson").open()):
        prior.setdefault(row["route"],row)
for route,new in added_lookup.items():
    old=prior_lookup.get(route)
    if old and old!=new:
        native_ids=set(old.get("native_ids",[])) | set(new.get("native_ids",[]))
        native_ids.update(v["native_id"] for v in (old,new) if v.get("native_id") is not None)
        prior_lookup[route]={"status":"native_route_conflict","native_ids":sorted(native_ids)}
    else:
        prior_lookup[route]=new
prepared=active/"merged-routes.ndjson"
with prepared.open("w") as stream:
    for row in sorted(prior.values(),key=lambda r:r["route"]):
        print(json.dumps(row,ensure_ascii=False),file=stream)
prepared.replace(active/"overlap-cursor.ndjson")
(active/"stock-route-crosswalk.json").write_text(json.dumps(prior_lookup,ensure_ascii=False,separators=(",",":"))+"\n")
added["combined_route_count_before_native_reconciliation"]=len(prior)
added["previous_comparison_ref"]="source-comparison-history.json"
(active/"fresh-routing-audit.json").write_text(json.dumps(added,ensure_ascii=False,indent=2)+"\n")
(active/"primary-stock-route-audit.json").write_text(json.dumps(added_join,ensure_ascii=False,indent=2)+"\n")
print({"initial":initial["new_routes_before_native_reconciliation"],
       "continuation":added["new_routes_before_native_reconciliation"],"combined":len(prior)},flush=True)
