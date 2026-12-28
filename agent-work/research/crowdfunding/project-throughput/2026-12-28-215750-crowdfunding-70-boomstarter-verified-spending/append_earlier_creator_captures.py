"""Append new primary captures for open native IDs behind the untouched current ranges."""
from collections import Counter
import json
from hashlib import sha256
from pathlib import Path
import sys

folder=Path(sys.argv[1])
cursor=folder/"overlap-cursor.ndjson"
audit_path=folder/"selection-audit.json"
audit=json.loads(audit_path.read_text())
prefix=cursor.read_bytes()
old=[json.loads(line) for line in prefix.splitlines()]
assert sha256(prefix).hexdigest()==audit["selected_sha256"] and len(old)==audit["selected"]
seen_routes={r["route"] for r in old}
seen_native={r["frame_native_id"] for r in old if r.get("frame_native_id")}
new=[]
in_path=folder/(sys.argv[2] if len(sys.argv)>2 else "alternate-earlier-originals.ndjson")
audit_key=sys.argv[3] if len(sys.argv)>3 else "earlier_creator_recovery"
for row in map(json.loads,in_path.open()):
    if row["route"] in seen_routes or row["frame_native_id"] in seen_native:
        continue
    seen_routes.add(row["route"])
    seen_native.add(row["frame_native_id"])
    new.append(row)
new.sort(key=lambda r:(r["collection"]!="CC-MAIN-2019-47",r["suffix"]=="rewards",
                       -int(r["length"]),r["route"]))
temp=folder/"active-creator-queue.tmp"
temp.write_bytes(prefix+"".join(json.dumps(r,ensure_ascii=False)+"\n" for r in new).encode())
temp.replace(cursor)
audit["selected"]=len(old)+len(new)
audit["selected_sha256"]=sha256(cursor.read_bytes()).hexdigest()
audit["selected_exact_hints"]+=len(new)
audit[audit_key]={
    "start_position":len(old),"end_position_exclusive":audit["selected"],
    "source_candidate_stream_sha256":sha256(in_path.read_bytes()).hexdigest(),
    "appended_routes":len(new),"by_collection":dict(Counter(r["collection"] for r in new))
}
audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit[audit_key],flush=True)
