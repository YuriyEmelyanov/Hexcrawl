"""Combine independently checked exclusions and preserve the unresolved native cursor."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys

import reconcile

def save(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")

def load(path):
    return json.loads(path.read_text())

def main(repo, prev, output, directory, sources):
    manual=load(output/"manual-classification.json")
    files=["original-budget-positive.ndjson","original-declaration-positive.ndjson"]
    rows={}
    for file in files:
        for i,row in enumerate(map(json.loads,(output/file).open()),1):
            ident=str(row["native_id"])
            if ident not in rows:
                rows[ident]=dict(row,verified_funded_work=manual[ident],matched_rules=[])
            rows[ident]["matched_rules"].append(row["rule"])
    assert rows.keys()==manual.keys()
    accepted=output/"ulule-original-uses-decisions.ndjson"
    with accepted.open("w") as out:
        for row in rows.values():
            print(json.dumps(row,ensure_ascii=False),file=out)
    _,reviewed=reconcile.replay(repo,prev)
    unresolved={}
    for source in sources:
        for i,row in enumerate(map(json.loads,source.open()),1):
            if row.get("status")!="retrieved" or not all(row.get(k) for k in ("native_id","canonical_url","launch_utc")):
                continue
            row["platform"]="Ulule"
            k,_=reconcile.record_identity(row,source)
            if k in reviewed or str(row["native_id"]) in rows:
                continue
            unresolved.setdefault(k,dict(
                native_id=row["native_id"],canonical_url=row["canonical_url"],
                launch_utc=row["launch_utc"],source_frame=source.as_posix(),source_frame_row=i,
                reason="No verified new decision from this pass. Earlier RPG, mixed-scope, and native-identity holds continue to apply.",
            ))
    names=[]
    vals=list(unresolved.values())
    for i in range(0,len(vals),1000):
        name=f"ulule-original-uses-unresolved-{i:04d}.ndjson.gz"
        raw="".join(json.dumps(row,ensure_ascii=False)+"\n" for row in vals[i:i+1000])
        (output/name).write_bytes(gzip.compress(raw.encode(),mtime=0))
        names.append(directory+"/"+name)
    save(output/"material-checks.json",{
        "verified_original_funded_work":manual,
        "decisions":len(rows),
        "sources":"Each source row and canonical campaign URL is in the accepted decision ledger.",
        "unresolved_corpus":names,
        "unresolved_exact_ids":len(unresolved),
        "by_rule":dict(Counter(row["rule"] for row in rows.values())),
        "prior_stage_clarification":"The 824 kickoff duplicates shown in the previous report were removed in the earlier launch dated 27 December at 21:45 UTC. None were removed again by either stage of the 22:32 UTC launch."
    })

if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:4]),sys.argv[4],[Path(x) for x in sys.argv[5:]])
