"""Preserve original-source Kickstarter reward and alias adjudications."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

out=Path(sys.argv[1])
directory=sys.argv[2]
queue_ref=sys.argv[3]
queue=json.loads((out/"warc-next-queue.json").read_text())
full=list(map(json.loads,(out/"full-source.ndjson").open()))
decisions={}
for p in out.glob("kickstarter-*-decisions.ndjson"):
    for row in map(json.loads,p.open()):
        assert row["native_id"] not in decisions
        decisions[row["native_id"]]=row["rule"]
references=[]
stats=Counter()
lines=[]
for index,row in enumerate(full):
    native=row["native_id"]
    assert native==queue[index][3] and row["index"]==index
    state=row.get("reason") or "original_identity_verified"
    stats[state]+=1
    if row.get("verified_public_route_alias") and state=="original_identity_verified":
        stats["verified_public_route_alias"]+=1
    if row.get("reward_markup")=="NS-projects-reward" and state=="original_identity_verified":
        stats["legacy_reward_markup_restored"]+=1
    if native in decisions:
        stats["new_decisions_from_this_queue"]+=1
    payload={k:row[k] for k in ("native_id","source_url","source_locator","index","canonical_url","launch_utc",
                               "http_code","verified_public_route_alias","reward_markup") if k in row}
    verdict=decisions.get(native)
    payload.update(source_status=state,decision_status=("reviewed_new" if verdict else
                                                        row.get("reason") or "hold_unresolved"),rule=verdict)
    lines.append(json.dumps(payload,ensure_ascii=False))
for offset in range(0,len(lines),250):
    part=lines[offset:offset+250]
    filename=f"kickstarter-reward-cursor-{offset:04d}.ndjson.gz"
    packed=gzip.compress(("\n".join(part)+"\n").encode(),mtime=0)
    (out/filename).write_bytes(packed)
    references.append({"file":filename,"count":len(part),"start_zero_based":offset,
                       "sha256":sha256(packed).hexdigest()})
cursor={
    "queue_ref":queue_ref,"queue_length":len(queue),"requested":len(full),
    "next_position_zero_based":len(full) if len(full)<len(queue) else None,
    "status_counts":dict(stats),
    "request_ledger_chunks":references,
    "prior_open_captures_decided":len(decisions)-stats["new_decisions_from_this_queue"],
}
(out/"reward-cursor.json").write_text(json.dumps(cursor,ensure_ascii=False,indent=2)+"\n")
method={
    "method_audit":{"Kickstarter":"Reprocess open early records with newly accessible legacy pledge descriptions. Validate the WARC byte range, timestamp, launch time, archived URL and embedded native ID, then match the original ID and exact UTC launch time to the project inventory. No short-description-only exclusion."},
    "updates":{
        "Kickstarter":{
            "next":"Resume unopened reward archive positions if any. Select a new large single-source batch when the archive queue is exhausted. Search for public creator text for previously screened but insufficient launch records. Keep definitive exclusions closed.",
            "warc_results":directory+"/reward-cursor.json",
            "warc_resume_position_zero_based":cursor["next_position_zero_based"],
            "warc_batch_scope_size":len(queue)-len(full),
            "publisher_and_legacy_source_comparison":directory+"/next-source-options.json",
        },
        "v8":{
            "next":"At 70% known campaigns, recompute four v8 rankings against v7 with the verified campaign and reward evidence. Keep system-neutral signals separate from edition-specific sponsorships, preserving one native campaign unit.",
        },
    }
}
(out/"method.json").write_text(json.dumps(method,ensure_ascii=False,indent=2)+"\n")
