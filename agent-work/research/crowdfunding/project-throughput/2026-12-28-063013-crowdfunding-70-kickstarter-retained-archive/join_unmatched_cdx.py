"""Join untouched archive paths to the stocked first-party Kickstarter metadata."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

from kickstarter_wayback import project_url
from reconcile import replay

repo, folder, previous = map(Path,sys.argv[1:4])
files=list(map(Path,sys.argv[4:]))
queue={project_url(row["original_url"]):row for row in map(json.loads,(folder/"unjoined-cdx-index.ndjson").open())}
seen=defaultdict(set)
witnesses=defaultdict(list)
transport={}
prior=set(json.load(gzip.open(folder/"legacy-credited-native.json.gz","rt")))
prior.update(native for platform,native in replay(repo,previous)[1] if platform=="Kickstarter")

for file in files:
    count=0
    inventory=f"{file.parent.name}/{file.name}"
    with file.open("rb") as binary:
        digest=sha256()
        for block in iter(lambda:binary.read(1_048_576),b""):
            digest.update(block)
    try:
        with gzip.open(file,"rt") as source:
            for index,line in enumerate(source,1):
                obj=json.loads(line)
                data=obj.get("data") or obj
                if not isinstance(data,dict):
                    continue
                for pos,row in enumerate(data.get("projects") or [data]):
                    urldict=(row.get("urls") or {}).get("web") or {}
                    loc=urldict.get("project")
                    iid=row.get("id")
                    launch=row.get("launched_at")
                    if not loc or not isinstance(iid,int) or not launch:
                        continue
                    parsed=urlsplit(loc)
                    canonical=urlunsplit((parsed.scheme,parsed.netloc,parsed.path,"",""))
                    key=project_url(canonical)
                    if key not in queue:
                        continue
                    count+=1
                    seen[key].add(iid)
                    launched=datetime.fromtimestamp(int(launch),timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                    if row.get("name"):
                        item={"title":row["name"],"launch_utc":launched,"canonical_url":canonical,
                              "source_category":(row.get("category") or {}).get("slug"),
                              "inventory_source":inventory,"source_line":index,"source_row_in_line":pos}
                        witnesses[key,iid].append(item)
        error=None
    except (EOFError,json.JSONDecodeError) as exc:
        error=str(exc)
    transport[inventory]={"source_sha256":digest.hexdigest(),"matched_source_rows":count,"read_error":error}
results=[]
route_stock=[]
pending=[]
blocked=Counter()
for key,capture in queue.items():
    ids=seen.get(key,set())
    if not ids:
        blocked["unjoined"]+=1
        pending.append(dict(capture,reason="no_matching_canonical_url_in_this_metadata_join"))
        continue
    if len(ids)!=1:
        blocked["native_id_conflict"]+=1
        pending.append(dict(capture,reason="known_route_has_conflicting_native_ids"))
        continue
    native=next(iter(ids))
    if native in prior:
        blocked["previously_credited"]+=1
        continue
    rows=witnesses[key,native]
    if not rows or len({r["launch_utc"][:10] for r in rows})!=1:
        blocked["inconsistent_or_missing_launch_day"]+=1
        pending.append(dict(capture,reason="inconsistent_or_missing_launch_day"))
        continue
    if not "2010-01-01"<=rows[0]["launch_utc"]<"2026-12-04":
        blocked["outside_scope"]+=1
        continue
    result=dict(capture,frame_native_id=native)
    stock={"native_id":native,"canonical_url":rows[0]["canonical_url"],
           "inventory_witnesses":rows,"previously_credited":False}
    results.append(result)
    route_stock.append(stock)

results.sort(key=lambda r:(r["capture"],r["original_url"]))
for file,rows in (("next-capture-queue.ndjson",results),("next-route-stock.ndjson",route_stock),
                  ("pending-native-join.ndjson",pending)):
    with (folder/file).open("w") as out:
        for record in rows:
            print(json.dumps(record,ensure_ascii=False),file=out)
audit={"data_sources":transport,"raw_unjoined_routes":len(queue),"ready_unopened_routes":len(results),
       "pending_unopened_routes":len(pending),
       "held":blocked,"lookup_checkpoint":str(previous),
       "rule":"The project route, native ID and launch day must agree across the available stock. Missing and ambiguous records stay open."}
(folder/"enriched-queue-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
