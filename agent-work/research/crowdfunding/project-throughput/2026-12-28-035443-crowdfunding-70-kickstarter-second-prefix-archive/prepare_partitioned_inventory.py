"""Plan untouched snapshots from the new creator-prefix inventory."""
from collections import defaultdict, Counter
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

from kickstarter_wayback import index_rows,project_url
from reconcile import replay

repo,work,previous = map(Path,sys.argv[1:4])
stock=work.parent
source_dirs=(stock/"next51", stock/"next52", stock/"next53", stock/"next54")
old_routes=set()
for source,filename in ((source_dirs[0],"replay-queue.ndjson"),*((p,"archive-queue.ndjson") for p in source_dirs[1:])):
    with (source/filename).open() as stream:
        old_routes.update(project_url(r["original_url"]) for r in map(json.loads,stream))
_,previous_ids=replay(repo,previous)
credited=set(json.load(gzip.open(work/"legacy-credited-native.json.gz","rt")))
credited.update(native for platform,native in previous_ids if platform=="Kickstarter")
current_decisions=source_dirs[-1]/"kickstarter-wayback-decisions.ndjson"
if current_decisions.exists():
    credited.update(row["native_id"] for row in map(json.loads,current_decisions.open()))
sources={}
potential={}
for path in sorted((work/"partition-cdx").glob("wayback-partition-*.json")):
    with path.open() as stream:
        try:
            complete=bool(json.load(stream))
        except json.JSONDecodeError:
            complete=False
    count, fresh=0,0
    for row in index_rows(path):
        url=project_url(row["original_url"])
        count+=1
        if url in old_routes:
            continue
        fresh+=1
        old=potential.get(url)
        if old is None or row["capture"]<old["capture"]:
            potential[url]=row
    sources[path.name]={"valid_index_rows":count,"new_route_rows":fresh,"complete_response":complete}

local=[stock/"next28/guarded-input.ndjson",stock/"next39/archive/variant-screen-input.ndjson"]
matches=defaultdict(set)
witnesses=defaultdict(list)
excluded=Counter()
for file in local:
    if not potential:
        break
    for record in map(json.loads,file.open()):
        url=record.get("canonical_url")
        if not url:
            continue
        p=urlsplit(url)
        url=urlunsplit((p.scheme,p.netloc,p.path,"",""))
        route=project_url(url)
        native=record.get("native_id")
        if route not in potential or not isinstance(native,int):
            continue
        matches[route].add(native)
        witness=dict(title=record.get("title"), launch_utc=record.get("launch_utc"),
            source_category=record.get("category"),inventory_source=file.parent.name+"/"+file.name)
        if witness["title"] and witness["launch_utc"] and witness not in witnesses[route,native]:
            witnesses[route,native].append(witness)

queue=[]
route_stock=[]
for route,row in potential.items():
    ids=matches.get(route,set())
    if ids&credited:
        excluded["previously_credited_native"]+=1
        continue
    if len(ids)>1:
        excluded["known_route_has_conflicting_native_ids"]+=1
        continue
    native=next(iter(ids)) if ids else None
    if native:
        route_stock.append({"native_id":native,"canonical_url":row["original_url"],
            "inventory_witnesses":witnesses[route,native],"previously_credited":False})
    queue.append(dict(row,frame_native_id=native))
queue.sort(key=lambda r:(r["frame_native_id"] is None,r["capture"],r["original_url"]))
matched=[row for row in queue if row["frame_native_id"] is not None]
unmatched=[row for row in queue if row["frame_native_id"] is None]
for file,rows in (("archive-queue.ndjson",matched),("unjoined-cdx-index.ndjson",unmatched),
                  ("route-stock.ndjson",route_stock)):
    with (work/file).open("w") as out:
        for record in rows:
            print(json.dumps(record,ensure_ascii=False),file=out)
audit={"sources":sources,"previous_checkpoint":str(previous),"distinct_previously_queued_routes":len(old_routes),
       "possible_new_routes_before_native_guards":len(potential),"ready_new_routes":len(matched),
       "additional_routes_pending_native_join":len(unmatched),
       "queued_native_stock_witnesses":len(route_stock),"exclusions":excluded,
       "local_metadata_sources":[str(file) for file in local]}
(work/"archive-queue-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
