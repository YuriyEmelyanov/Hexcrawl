"""Preserve a completed interval, exact source locators, verified decisions and next cursor."""
from collections import Counter
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
prior=Path(sys.argv[2])
previous=json.loads(prior.read_text())
config=json.loads((folder/"stage-config.json").read_text())
directory=config["directory"]
start,stop=map(int,sys.argv[3:5])

def write(name,data):
    (folder/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")

def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream,"sha256").hexdigest()

def rows(name):
    with (folder/name).open() as stream:
        yield from map(json.loads,stream)

def chunks_for(name,index,size):
    source=list(rows(name+".ndjson"))
    paths=[]
    for offset in range(0,len(source),size):
        path=folder/f"{name}-{offset:05d}.ndjson.gz"
        text="".join(json.dumps(obj,ensure_ascii=False)+"\n" for obj in source[offset:offset+size])
        path.write_bytes(gzip.compress(text.encode(),mtime=0))
        paths.append(directory+"/"+path.name)
    index[name]={"rows":len(source),"refs":paths}

audit=json.loads((folder/"bulk-screen-audit.json").read_text())
regular=list(rows("warc-source-attempts.ndjson"))
manual=json.loads((folder/"regional-review.json").read_text())
manual_by_id={row["native_id"]:row for row in manual if row["disposition"]=="excluded"}
record_by_id={row["native_id"]:row for row in regular if row.get("native_id") and not row.get("historical_attempt") and not row.get("error")}
decided={row["native_id"] for row in rows("kickstarter-bulk-decisions.ndjson")}
additional=set(manual_by_id)&set(record_by_id)-decided
fields=("native_id","title","launch_utc","source_url","filename","offset","length","timestamp","source_sha256","digest","route")
with (folder/"manual-original-exclusions.ndjson").open("w") as stream:
    for native in sorted(additional):
        bound={key:record_by_id[native][key] for key in fields}
        print(json.dumps({**bound,**manual_by_id[native],"platform":"Kickstarter","verdict":"excluded"},ensure_ascii=False),file=stream)
with (folder/"kickstarter-bulk-open-holds.ndjson").open() as stream:
    source=[row for row in map(json.loads,stream) if row["native_id"] not in additional]
with (folder/"kickstarter-bulk-open-holds.ndjson").open("w") as stream:
    for row in source:
        print(json.dumps(row,ensure_ascii=False),file=stream)
limits=json.loads((folder/"native-queue-audit.json").read_text())
exact=json.loads((folder/"exact-archive-overlap.json").read_text())
routes=json.loads((folder/"stock-route-crosswalk.json").read_text())
queue_path=folder/"overlap-cursor.ndjson"
next_routes=[]
for index,row in enumerate(rows("overlap-cursor.ndjson")):
    status=routes.get(row["route"],{})
    if index<stop or row.get("prior_range_source") or status.get("status") in {"already_credited","native_route_conflict"}:
        continue
    native=row["frame_native_id"] or status.get("native_id")
    next_routes.append({**row,"frame_native_id":native})
next_routes.sort(key=lambda r:(not bool(r["frame_native_id"]),r["suffix"]!="description",r["queue_position"]))
with (folder/"next-unopened-native-queue.ndjson").open("w") as stream:
    for row in next_routes:
        print(json.dumps(row,ensure_ascii=False),file=stream)
pieces={}
for name,step in (("warc-source-attempts",600),("regional-candidate-triage",350),
                  ("population-novel",450)):
    chunks_for(name,pieces,step)
# The reproducible seed remains the public index and exact source-file crosswalk.
# Preserve the first large prioritized queue as a conveniently resumable checkpoint.
priority_limit=7500
with (folder/"next-priority-warc.ndjson").open("w") as stream:
    for row in next_routes[:priority_limit]:
        print(json.dumps(row,ensure_ascii=False),file=stream)
chunks_for("next-priority-warc",pieces,1450)
pop=pieces["population-novel"]["rows"]
if pop:
    ks=next(r for r in previous["platform_coverage"] if r["platform"]=="Kickstarter")
    write("population-update.json",{"adjustment":pop,"platforms":{"Kickstarter":{"previous_minimum":ks["minimum_known"],
        "new_minimum":ks["minimum_known"]+pop,"new_launch_identity_refs":pieces["population-novel"]["refs"],
        "comparison":"Exact original campaign IDs and launch dates, against the named population union. Years with unkeyed census additions stay held."}}})
write("public-index-comparison.json",{kind:[json.loads(p.read_text()) for p in sorted((folder/kind).glob("*-audit.json"))]
                                      for kind in ("index","archive-alt")})
before=len(next_routes)
resume={
 "source_queue_positions_attempted":{"start":start,"end_exclusive":stop,"fetched_archived_records":len(regular),
                                     "previous_exact_capture_overlap":audit["transport"].get("identical_archived_range_already_attempted",0)},
 "queue_sha256":digest(queue_path),
 "combined_original_index":limits,
 "prior_exact_range_inventory":exact["counts"],
 "remaining_unopened_distinct_routes":before,
 "remaining_with_exact_joined_native_hint":sum(bool(r.get("frame_native_id")) for r in next_routes),
 "next_queue_count":pieces["next-priority-warc"]["rows"],
 "next_queue_sha256":digest(folder/"next-priority-warc.ndjson"),
 "transport_and_next_refs":pieces,
 "rules":"Retrieve publicly archived responses, not launch decisions. Match native identity/date/route and original content first. Earlier exact WARC ranges and already credited IDs stay closed.",
}
write("public-warc-cursor.json",resume)
print(json.dumps({"attempted":len(regular),"primary_excluded":audit["decisions"],
                  "manual_excluded":len(additional),"earliest_indexed":start,
                  "next_priority":pieces["next-priority-warc"]["rows"],"remaining_unopened":before,
                  "remaining_with_exact_joined_native_hint":resume["remaining_with_exact_joined_native_hint"],
                  "population_delta":pop},ensure_ascii=False),flush=True)
