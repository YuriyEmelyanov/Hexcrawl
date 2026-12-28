"""Upgrade a saved primary queue only when a distinct original description capture is available."""
from collections import Counter, defaultdict
from hashlib import file_digest
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
prior=Path(sys.argv[2])
limit=int(sys.argv[3])
known={x["route"] for x in map(json.loads,(prior/"overlap-cursor.ndjson").open())}
recent_attempts=set()
for path in prior.glob("original-warcs-*.ndjson"):
    for row in map(json.loads,path.open()):
        recent_attempts.add((row["filename"],row["offset"],row["length"]))
already_range=set()
for row in map(json.loads,(prior/"overlap-cursor.ndjson").open()):
    if row.get("prior_range_source"):
        already_range.add((row["filename"],row["offset"],row["length"]))
queue=list(map(json.loads,(folder/"overlap-cursor.ndjson").open()))[:limit]
lookups={row["route"]:row for row in queue}
alternatives=defaultdict(list)
fresh={}
audits=[]
counts=Counter()
def rank(row):
    return row["suffix"]=="description",row["timestamp"]


ignored=recent_attempts|already_range
for file in sorted((folder/"compare-index").glob("*-captures.ndjson")):
    with file.open("rb") as stream:
        digest=file_digest(stream,"sha256").hexdigest()
    audit=Counter()
    for row in map(json.loads,file.open()):
        if row["mime"]=="warc/revisit" or (row["filename"],row["offset"],row["length"]) in ignored:
            continue
        r=row["route"]
        if r in lookups:
            alternatives[r].append(row)
            audit["priority_route_capture"]+=1
        if r not in known:
            seen=fresh.get(r)
            if seen is None or rank(row)>rank(seen):
                fresh[r]=row
            audit["new_route_capture"]+=1
    audits.append({"filename":file.name,"sha256":digest,"counts":dict(audit)})

out=[]
for old in queue:
    alternatives_for_row=alternatives.get(old["route"],[])
    novel_descriptions=[row for row in alternatives_for_row if row["suffix"]=="description" and row["digest"]!=old["digest"]]
    if old["suffix"]!="description" and novel_descriptions:
        better=max(novel_descriptions,key=rank)
        if better["timestamp"]>=old["timestamp"][:4]+"0101000000":
            old={**better,"frame_native_id":old.get("frame_native_id"),
                 "queue_position":old["queue_position"],"replaced_payload_digest":old["digest"]}
            counts["upgraded_to_distinct_original_description"]+=1
    counts["selected_"+(old["suffix"] or "root")]+=1
    out.append(old)
with (folder/"upgraded-priority-cursor.ndjson").open("w") as stream:
    for row in out:
        print(json.dumps(row,ensure_ascii=False),file=stream)
with (folder/"new-comparison-routes.ndjson").open("w") as stream:
    for key in sorted(fresh):
        print(json.dumps(fresh[key],ensure_ascii=False),file=stream)
audit={"queue_count":len(queue),"class_of_source":dict(counts),"new_archive_routes":len(fresh),"read_source_ranges":audits}
(folder/"alternative-source-join.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit,flush=True)
