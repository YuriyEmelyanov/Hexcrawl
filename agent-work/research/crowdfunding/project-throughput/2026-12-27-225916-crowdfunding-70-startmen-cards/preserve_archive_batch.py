"""Preserve original sources, exact unresolved cursor and verified decision accounting."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

from startmen_cards import cards

folder=Path(sys.argv[1])
directory=sys.argv[2]
inputs=sorted(folder.glob("saved-attempt-*.ndjson"))
targets=cards(Path("batch70/next44/startmen-index.json"))
source_refs=[]
all_attempts=[]
def put(name,obj):
    (folder/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n")
def chunks(prefix,values,step=500):
    refs=[]
    for i in range(0,len(values),step):
        name=f"{prefix}-{i:04d}.ndjson.gz"
        rows=values[i:i+step]
        data="".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows).encode()
        (folder/name).write_bytes(gzip.compress(data,mtime=0))
        refs.append(f"{directory}/{name}")
    return refs

recorded=set()
duplicate_archive_copies=0
for cached in sorted(folder.glob("archive-attempts-*.ndjson.gz")):
    with gzip.open(cached,"rt") as source:
        for row in map(json.loads,source):
            observation=(row["tracker_id"],row["archive_capture"])
            if observation in recorded:
                duplicate_archive_copies+=1
                continue
            recorded.add(observation)
            all_attempts.append(row)
    source_refs.append(directory+"/"+cached.name)
for p in inputs:
    lines=[]
    for row in map(json.loads,p.open()):
        observation=(row["tracker_id"],row["archive_capture"])
        if observation in recorded:
            duplicate_archive_copies+=1
            continue
        recorded.add(observation)
        lines.append(row)
    all_attempts.extend(lines)
    source_refs.extend(chunks(p.stem,lines))
unique_attempted={r["tracker_id"] for r in all_attempts}
unattempted=[r for r in targets if r["tracker_id"] not in unique_attempted]
errors=Counter(r.get("observed_error",r["status"]) for r in all_attempts if r["status"]=="retrieval_failed")
cursor={
    "full_allowlisted_source_cards":len(targets),
    "unique_tracker_cards_attempted":len(unique_attempted),
    "attempts":len(all_attempts),
    "distinct_archived_attempts":len(recorded),
    "duplicate_source_record_copies_removed":duplicate_archive_copies,
    "not_yet_attempted":len(unattempted),
    "not_yet_attempted_refs":chunks("unattempted-startmen-card",unattempted),
    "attempted_records":source_refs,
    "transport_failures_by_returned_message":dict(errors),
    "first_unattempted_tracker_ids_sorted":sorted(r["tracker_id"] for r in unattempted)[:10],
}
decided_ids={r["tracker_id"] for f in folder.glob("*-startmen-decisions.ndjson")
             for r in map(json.loads,f.open())}
candidate_capture_index=json.loads((folder/"startmen-multicapture-index.json").read_text())
scope_by_tracker={}
for row in all_attempts:
    k=row["tracker_id"]
    state=scope_by_tracker.setdefault(k,{"any_pitch":False,"latest_capture":""})
    state["any_pitch"] |= len(row.get("pitch") or "")>=36
    state["latest_capture"]=max(state["latest_capture"],row["archive_capture"])
next_by_id={}
for row in candidate_capture_index[1:]:
    key,capture,url,*_=row
    tail=key.rsplit("/",1)[-1]
    if not tail.isdigit():
        continue
    ident=int(tail)
    if ident in decided_ids or ident not in scope_by_tracker or (ident,capture) in recorded:
        continue
    meta=scope_by_tracker[ident]
    if meta["any_pitch"] or capture<=meta["latest_capture"]:
        continue
    if ident not in next_by_id or capture>next_by_id[ident][1]:
        next_by_id[ident]=row
alternative=[candidate_capture_index[0],*(next_by_id[i] for i in sorted(next_by_id))]
alternative_name="archive-future-different-captures.json.gz"
(folder/alternative_name).write_bytes(gzip.compress(json.dumps(alternative,ensure_ascii=False).encode(),mtime=0))
cursor["untouched_different_captures"]=len(next_by_id)
cursor["untouched_different_captures_ref"]=directory+"/"+alternative_name
put("archive-queue-cursor.json",cursor)
decided={(r["platform"],str(r["native_id"]))
         for f in folder.glob("*-startmen-decisions.ndjson")
         for r in map(json.loads,f.open())}
holds=[r for r in map(json.loads,(folder/"startmen-exact-unresolved.ndjson").open())
       if (r["platform"],str(r["native_id"])) not in decided]
for r in map(json.loads,(folder/"startmen-provisional-decisions.ndjson").open()):
    if (r["platform"],str(r["native_id"])) not in decided:
        holds.append({
            "native_id":r["native_id"],"tracker_id":r["tracker_id"],"canonical_url":r["canonical_url"],
            "platform":r["platform"],"title":r["title"],"reason":"pending_manual_confirmation_of_positive_screen",
            "source_ref":r["archive_url"]
        })
held_refs=chunks("startmen-exact-unresolved",holds)
population_candidates=list(map(json.loads,(folder/"startmen-observed-in-scope.ndjson").open()))
observed_refs=chunks("startmen-in-scope-original-routes",population_candidates,step=1400)
with (folder/"category-title-evidence.ndjson").open() as source:
    witnesses=[r for r in map(json.loads,source) if r["tracker_id"] in unique_attempted]
category_refs=chunks("startmen-category-corroboration",witnesses,step=900)
put("source-diagnostics.json",{"held_corpus":held_refs,"verified_observed_scope_refs":observed_refs,"category_corroboration_refs":category_refs,"holds":len(holds),"attempted_index_refs":source_refs,
                             "unattempted_refs":cursor["not_yet_attempted_refs"]})
