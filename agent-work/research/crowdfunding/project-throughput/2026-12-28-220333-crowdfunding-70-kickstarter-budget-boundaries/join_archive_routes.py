"""Reconcile public archived routes against previously used source snapshots and candidate launch IDs."""
import gzip
import json
from collections import defaultdict, Counter
from hashlib import file_digest
from pathlib import Path
import sys
from urllib.parse import urlsplit

from recover_bulk_captures import safe_route
from reconcile import replay

root,previous,folder=map(Path,sys.argv[1:4])
input_paths=tuple(map(Path,sys.argv[4:]))
keys={}
for line in (folder/"overlap-cursor.ndjson").open():
    row=json.loads(line)
    keys[row["route"]]=row.get("frame_native_id")
matches=defaultdict(set)
remaining=Counter()
_,replayed=replay(root,previous)
with gzip.open(folder/"legacy-credited-native.json.gz","rt") as stream:
    historic={int(n) for n in json.load(stream)}
historic.update(int(n) for platform,n in replayed if platform=="Kickstarter")
sources={}
for path in input_paths:
    records=0
    links=0
    with gzip.open(path,"rt") as source:
        for line in source:
            outer=json.loads(line)
            entry=outer.get("data") or outer
            for record in entry.get("projects") or [entry]:
                records+=1
                url=((record.get("urls") or {}).get("web") or {}).get("project")
                route=safe_route(url)
                if route in keys and record.get("id"):
                    matches[route].add(int(record["id"]))
                    links+=1
    with path.open("rb") as stream:
        sources[str(path)]={"archive_sha256":file_digest(stream,"sha256").hexdigest(),"records":records,"matched_observations":links}
rows={}
for route,ids in matches.items():
    expected=keys[route]
    if expected is not None:
        ids.add(int(expected))
    if len(ids)>1:
        rows[route]={"status":"native_route_conflict","native_ids":sorted(ids)}
    elif native:=next(iter(ids),None):
        rows[route]={"status":"already_credited" if native in historic else "identified_open","native_id":native}
    if route in rows:
        remaining[rows[route]["status"]]+=1
(folder/"primary-stock-route-audit.json").write_text(json.dumps({"sources":sources,"outcomes":dict(remaining)},ensure_ascii=False,indent=2)+"\n")
crosswalk = folder / "stock-route-crosswalk.json"
pending = crosswalk.with_suffix(".tmp")
pending.write_text(json.dumps(rows,ensure_ascii=False,separators=(",",":"))+"\n")
pending.replace(crosswalk)
print(dict(remaining),flush=True)
