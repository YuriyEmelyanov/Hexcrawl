"""Verify manual French itemized-expense judgments against original creator accounts and exact IDs."""
import csv
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import sys

from ulule_production import clean

root = Path(sys.argv[1])
rows = {r["position"]:r for r in map(json.loads,(root/"ulule-itemized-candidates.ndjson").open())}
judgments = dict()
with (root/"ulule-itemized-judgments.tsv").open() as source:
    for position, *checks in csv.reader(source,delimiter="\t"):
        position = int(position)
        assert position not in judgments and len(checks)==3
        judgments[position]=checks
native_to_position = {r["native_id"]:i for i,r in rows.items()}
input_paths = sorted({s["file"] for i in rows for s in rows[i]["sources"].values()})
actual_origins = {}
source_hashes = {}
for path in map(Path,input_paths):
    with path.open("rb") as file:
        source_hashes[str(path)] = file_digest(file,"sha256").hexdigest()
    for pos, original in enumerate(map(json.loads,path.open()),1):
        key = str(original.get("native_id") or "")
        if key not in native_to_position:
            continue
        signature = original.get("body_sha256") or original.get("body_hash")
        evidence = rows[native_to_position[key]]["sources"].get(signature)
        if evidence and evidence["file"]==str(path) and evidence["row"]==pos:
            budget = clean(original.get("campaign_uses") or original.get("project_uses"))
            story = clean(original.get("campaign_description") or original.get("project_description"))
            actual_origins[signature] = (budget, story)
accepted=[]
holds=[]
for i,row in rows.items():
    record = {"platform":"Ulule","native_id":row["native_id"],"title":row["title"]}
    identities = row["sources"]
    urls = {(x["canonical_url"].rstrip("/"),x["launch_utc"][:10]) for x in identities.values()}
    reason = "Itemized creator evidence pending bounded deliverable review"
    if i in judgments:
        basis, *cues = judgments[i]
        matching = []
        for key in identities:
            budget, story = actual_origins.get(key, ("",""))
            if all(clean(cue) in budget+" "+story for cue in cues) and any(clean(cue) in budget for cue in cues):
                matching.append(key)
        if len(urls)==1 and len(matching)==len(identities):
            source = dict(identities[matching[0]])
            source.pop("budget_items")
            accepted.append({**record,**source,"source_url": source["source_url"] or source["canonical_url"],
                             "rule":"ulule_funded_original_itemized_expense","verdict":"excluded",
                             "scope_evidence":basis,"locators":cues,"checked_source_versions":len(identities)})
            continue
        reason = "At least one capture lacks both exact cues or a launch alias is unresolved"
        print(i, row["title"], reason, file=sys.stderr)
    holds.append({**record,"reason":reason,
                  "sources":[{k:v for k,v in proof.items() if k != "budget_items"} for proof in identities.values()]})
out=lambda rows:"".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows)
(root/"original-ulule-production-decisions.ndjson").write_text(out(accepted))
(root/"ulule-itemized-holds-00000.ndjson.gz").write_bytes(gzip.compress(out(holds).encode(),mtime=0))
audit_path=root/"original-ulule-production-audit.json"
audit = json.loads(audit_path.read_text())
audit.update(candidate_exact_launches=len(rows), manually_read_attempted=len(judgments),
             manually_accepted=len(accepted), open_candidates=len(holds), input_sha256=source_hashes)
audit["accepted"]={"verified_original_specific_itemized_expense":len(accepted)}
audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(len(accepted),len(holds),flush=True)
