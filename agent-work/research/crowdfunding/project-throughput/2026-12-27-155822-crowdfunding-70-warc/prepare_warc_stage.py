"""Save reproducible source coordinates and review status for each requested capture."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
directory=sys.argv[2]
original_plan=sys.argv[3]
queue=json.loads(Path(sys.argv[4]).read_text())
cases=json.loads((folder/"material-checks.json").read_text())
parts={}
for path in folder.glob("kickstarter-*-decisions.ndjson"):
    for row in map(json.loads,path.open()):
        assert row["native_id"] not in parts
        parts[row["native_id"]]=row["rule"]
holds={row["native_id"]:row.get("reason") for row in
       map(json.loads,(folder/"kickstarter-original-story-holds.ndjson").open())}
sources=list(map(json.loads,(folder/"full-source.ndjson").open()))
by_status,confirmed_years,reviewed_years=Counter(),Counter(),Counter()
marks,start=[],None
files=[]
def flush(batch,offset):
    name=f"kickstarter-request-cursor-{offset:04d}.ndjson.gz"
    content=gzip.compress(("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in batch)).encode(),mtime=0)
    (folder/name).write_bytes(content)
    files.append({"file":name,"start_zero_based":offset,"count":len(batch),"sha256":sha256(content).hexdigest()})

for position,row in enumerate(sources):
    assert row["index"]==position and row["native_id"]==queue[position][3]
    if start is None:
        start=position
    native=row["native_id"]
    status=row.get("reason") or "original_identity_verified"
    by_status[status]+=1
    if not row.get("reason") and row.get("launch_utc"):
        assert int(row["launch_utc"][:4])==queue[position][0]
        confirmed_years[queue[position][0]]+=1
    disposition="reviewed_new" if native in parts else holds.get(native) or status
    if disposition=="reviewed_new":
        reviewed_years[queue[position][0]]+=1
    keep={k:row[k] for k in ("native_id","source_url","source_locator","index","canonical_url","launch_utc","http_code")
          if k in row}
    marks.append(dict(keep,source_status=status,decision_status=disposition))
    if len(marks)==400:
        flush(marks,start)
        marks,start=[],None
if marks:
    flush(marks,start)
cursor={
    "queue_ref":original_plan,"queue_length":len(queue),"requested":len(sources),
    "next_position_zero_based":len(sources) if len(sources)<len(queue) else None,
    "request_ledger_chunks":files,"source_statuses":dict(by_status),
    "verified_original_identity_by_launch_year":dict(sorted(confirmed_years.items())),
    "new_reviewed_by_launch_year":dict(sorted(reviewed_years.items())),
    "summary_of_holds":{"count":len(sources)-len(parts),"resolved":len(parts)},
}
(folder/"warc-cursor.json").write_text(json.dumps(cursor,ensure_ascii=False,indent=2)+"\n")
confirmed=[row for row in cases["cases"] if row["disposition"]=="included" and row["native_id"] in parts]
case_ids={case["native_id"] for case in confirmed}
cases["confirmed_regional_hex_signals_added"]=len(confirmed)
(folder/"material-checks.json").write_text(json.dumps(cases,ensure_ascii=False,indent=2)+"\n")
warc_next=(
    "Resume the original archive queue at the first unread verified route."
    if cursor["next_position_zero_based"] is not None else
    "The frozen exact-route capture queue is exhausted. Request an alternative dated source only when it supplies new creator evidence. See third-source-check.json for the archived index and enrichment options."
)
method={
    "method_audit":{"Kickstarter":"Validate each WARC byte range, original HTTP document, matching URL route, native project ID, and original UTC launch year. Screen all categories. Classify only affirmative funded offers or manual findings from first-party material."},
    "updates":{
        "Kickstarter":{
            "next":warc_next,"warc_resume_position_zero_based":cursor["next_position_zero_based"],
            "warc_results":directory+"/warc-cursor.json",
            "warc_batch_scope_size":len(queue)-len(sources),
            "alternative_sources_next":directory+"/third-source-check.json",
        },
        "v8":{
            "archival_signals":directory+"/material-checks.json",
            "next":"Evaluate the saved source-backed additions under the v7 calibration after the 70 percent integer condition. Do not assign multiple system signals from the same mixed-tier campaign total.",
            "new_confirmed_kickstarter_campaign_ids":sorted(case_ids),
        },
    }
}
(folder/"method.json").write_text(json.dumps(method,ensure_ascii=False,indent=2)+"\n")
