"""Replay hand-read firm procurement cases against the matching original author bodies."""
from collections import Counter
import csv
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

from boomstarter_creator_budget import norm

root = Path(sys.argv[1])
rows = {r["position"]:r for r in map(json.loads,(root/"boomstarter-procurement-candidates.ndjson").open())}
judgments = dict()
with (root/"boomstarter-procurement-judgments.tsv").open() as source:
    for position, *checks in csv.reader(source,delimiter="\t"):
        position = int(position)
        assert position not in judgments and len(checks)==3
        judgments[position]=checks
native_to_position = {r["native_id"]:i for i,r in rows.items()}
input_paths = sorted({s["source_path"] for i in rows for s in rows[i]["sources"].values()})
actual_origins = {}
source_hashes = {}
for path in map(Path,input_paths):
    with path.open("rb") as file:
        source_hashes[str(path)] = file_digest(file,"sha256").hexdigest()
    for pos, original in enumerate(map(json.loads,path.open()),1):
        key = str(original.get("native_id") or "")
        if key not in native_to_position:
            continue
        identity = str(original.get("archive_url"))+" "+str(original.get("source_sha256"))
        evidence = rows[native_to_position[key]]["sources"].get(identity)
        if evidence and evidence["source_path"]==str(path) and evidence["frame_row"]==pos:
            actual_origins[identity] = norm(original.get("story") or "")
accepted=[]
holds=[]
counts=Counter()
for i,row in rows.items():
    record = {"platform":"Boomstarter","native_id":row["native_id"],"title":row["title"]}
    identities = row["sources"]
    urls = {urlsplit(x["canonical_url"]).path.rstrip("/") for x in identities.values()}
    reason = "Requires a bounded deliverable stated together with its commissioned work or end use."
    if i in judgments:
        basis, *cues = judgments[i]
        witnesses = [actual_origins.get(key,"") for key in identities]
        matching = [key for key,body in zip(identities,witnesses) if all(norm(cue) in body for cue in cues)]
        if len(urls)==1 and len(matching)==len(identities):
            source = dict(identities[matching[0]])
            source.pop("funding_windows")
            accepted.append({**record,**source,"source_url":source["archive_url"],"rule":"verified_original_specific_procurement",
                             "verdict":"excluded","scope_evidence":basis,"locators":cues,
                             "checked_source_versions":len(identities)})
            continue
        reason = "An original capture did not reproduce both exact cues or a route alias remains unresolved."
        counts["cases_held_for_capture_or_alias_check"] += 1
        print(row["title"], reason, file=sys.stderr)
    holds.append({**record,"reason":reason,
                  "sources":[{k:v for k,v in proof.items() if k != "funding_windows"} for proof in identities.values()]})
out=lambda rows:"".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows)
(root/"original-boomstarter-creator-decisions.ndjson").write_text(out(accepted))
(root/"boomstarter-procurement-holds-00000.ndjson.gz").write_bytes(gzip.compress(out(holds).encode(),mtime=0))
audit_path=root/"original-boomstarter-creator-audit.json"
audit = json.loads(audit_path.read_text())
audit.update(candidate_exact_launches=len(rows), manually_read_attempted=len(judgments),
             manually_accepted=len(accepted), open_candidates=len(holds), input_sha256=source_hashes, withheld=dict(counts))
audit["accepted"]={"specific_procurement_from_original_author":len(accepted)}
audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(len(accepted),len(holds),flush=True)
