"""Append new archive ranges while preserving every attempted cursor position."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import random
import sys

folder=Path(sys.argv[1])
max_late=int(sys.argv[2])
active=folder/"overlap-cursor.ndjson"
audit_path=folder/"selection-audit.json"
audit=json.loads(audit_path.read_text())
prefix=active.read_bytes()
original=[json.loads(line) for line in prefix.splitlines()]
assert len(original)==audit["selected"] and hashlib.sha256(prefix).hexdigest()==audit["selected_sha256"]
seen_routes={r["route"] for r in original}
seen_ids={r["frame_native_id"] for r in original if r.get("frame_native_id")}
for source in folder.glob("original-warcs-*.ndjson"):
    seen_ids.update(r["native_id"] for r in map(json.loads,source.open()) if r.get("native_id"))
path=folder/"compare-untouched"
lookup=json.loads((path/"stock-route-crosswalk.json").read_text())
early=[]
late=[]
for row in map(json.loads,(path/"overlap-cursor.ndjson").open()):
    route=row["route"]
    match=lookup.get(route,{})
    native=match.get("native_id") or row.get("frame_native_id")
    if route in seen_routes or native in seen_ids or match.get("status") in {"already_credited","native_route_conflict"}:
        continue
    seen_routes.add(route)
    if native:
        seen_ids.add(native)
    items=early if row["collection"]<"CC-MAIN-2019" else late
    items.append({**row,"frame_native_id":native})
early.sort(key=lambda r:(not bool(r.get("frame_native_id")),r["suffix"]=="rewards",r["collection"],-int(r["length"]),r["route"]))
late.sort(key=lambda r:(not bool(r.get("frame_native_id")),r["collection"],r["route"]))
sample=[]
if max_late:
    population=late if max_late>=len(late) else random.Random(9315).sample(late,k=max_late)
    sample=sorted(population,key=lambda r:(r["collection"],r["route"]))
extra=early+sample
assert len({r["route"] for r in original+extra})==len(original)+len(extra)
if extra:
    part=(folder/"overlap-cursor.tmp")
    part.write_bytes(prefix+"".join(json.dumps(r,ensure_ascii=False)+"\n" for r in extra).encode())
    part.replace(active)
    audit["selected"]+=len(extra)
    audit["selected_sha256"]=hashlib.sha256(active.read_bytes()).hexdigest()
    audit["selected_exact_hints"]+=sum(bool(r.get("frame_native_id")) for r in extra)
    rounds=audit.setdefault("reconciled_queue_extensions",[])
    rounds.append({"start":len(original),"stop_exclusive":audit["selected"],"early_new":len(early),"later_sample":len(sample),
                   "later_not_selected":len(late)-len(sample),"by_collection":dict(Counter(r["collection"] for r in extra)),
                   "route_join_sha256":hashlib.sha256((path/"stock-route-crosswalk.json").read_bytes()).hexdigest()})
    audit_path.write_text(json.dumps(audit,indent=2)+"\n")
    print(rounds[-1],flush=True)
else:
    print("No new routes eligible for this selection.",flush=True)
