"""Close Game On Tabletop author offers from the exact published pending cohort."""
import argparse
import base64
import csv
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
from unicodedata import combining, normalize

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--preview",action="store_true")
args=parser.parse_args()
root=Path(__file__).parent
before=root.parent/"batch128"
def load(path):
    return json.loads(path.read_bytes())
def read_pack(path):
    return gzip.decompress(base64.b64decode(path.read_bytes()))
def put(name,value):
    (root/name).write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")
def norm(s):
    return " ".join("".join(c for c in normalize("NFKD",s.casefold().replace("’","'")) if not combining(c)).split())
old={r["native_id"]:r for r in json.loads(read_pack(before/"open-campaigns.json.gz.b64"))}
approved={i for i,r in old.items() if r["status"]=="held_required_scope_evidence"}
assert len(old)==442 and len(approved)==405
receipt={r["native_id"]:r for r in json.loads(read_pack(before/"source-receipts.json.gz.b64"))}
prior_ids={r["native_id"] for p in before.glob("decisions-*ndjson") for r in map(json.loads,p.read_text().splitlines())}|{int(i) for i in load(before/"history-audit.json")["raw_credit_refs"]}
assert not prior_ids & approved
manual={}
with (root/"manual-evidence.tsv").open() as f:
    for row in csv.reader(f,delimiter="\t"):
        i,rule,subject,proof,source=row
        i=int(i)
        assert i in approved and i not in manual, i
        manual[i]=(rule,norm(subject),norm(proof),source)
witness_file=root/"source-witnesses.json.gz.b64"
portable = json.loads(read_pack(witness_file)) if witness_file.exists() else {}
collected = {}
regional=load(root/"regional-evidence.json")
qualified={r["native_id"]:r for r in regional if r.get("verified_qualified")}
assert not manual.keys() & qualified.keys() and qualified.keys() <= approved
new=[]
still=[]
not_reproduced=[]
for i in sorted(old):
    if i not in manual and i not in qualified:
        still.append(old[i])
        continue
    original = before/"project-pages"/(str(i)+".json")
    r = load(original) if original.exists() else portable[str(i)]["source"]
    assert r["sha256"]==receipt[i]["source_sha256"]
    assert r["catalogue_title"]==old[i]["title"] and r["source_url"]==old[i]["canonical_url"]
    assert r["phase"]==["campaign"] and r["launch_utc"][:10]<"2026-12-04"
    out=dict(platform="Game On Tabletop",native_id=i,source_url=r["source_url"],title=r["catalogue_title"],
         author_story_sha256=r["sha256"],launch_utc=r["launch_utc"],platform_outcome=r["observed_outcome"])
    if i in qualified:
        out.update(verdict="included",regional_evidence=qualified[i])
    else:
        rule,subject,proof,source=manual[i]
        if original.exists():
            fields=[("catalogue_title",0,r["catalogue_title"]),("catalogue_pitch",0,r["catalogue_pitch"])]
            fields.extend(("author_story",j,x) for j,x in enumerate(r["paragraphs"],1))
            fields.extend(("rewards",j,x) for j,x in enumerate(r["rewards"],1))
        else:
            fields=portable[str(i)]["fields"]
        normalized=[norm(field[2]) for field in fields]
        subjects=[field for field,value in zip(fields,normalized) if subject in value]
        proofs=[field for field,value in zip(fields,normalized) if proof in value]
        maybe=[(x,y) for x in subjects for y in proofs if x!=y and x[2]!=y[2]]
        if not maybe:
            still.append(old[i])
            not_reproduced.append(i)
            continue
        def location(x):
            field,paragraph,text=x
            return dict(field=field,paragraph_1based=paragraph,excerpt=text[:240])
        a,b=maybe[0]
        collected[str(i)] = {"source": {key: r[key] for key in ("sha256","catalogue_title","source_url","phase", "launch_utc","observed_outcome")}, "fields": [a,b]}
        out.update(verdict="excluded",disposition=rule,authored_subject=location(a),
                  corroboration=location(b),secondary_primary_url=source or None)
    new.append(out)
confirmed={r["native_id"] for r in new}
assert len(new)==len(confirmed)==len(old)-len(still)
assert confirmed <= approved and not confirmed & prior_ids
if args.preview:
    print("Unresolved locators",not_reproduced)
    for r in new:
        print(r["native_id"],r["title"],r["verdict"],r.get("disposition"),sep="\t")
    raise SystemExit
assert not not_reproduced,not_reproduced
witness_file.write_bytes(base64.b64encode(gzip.compress(json.dumps(collected,ensure_ascii=False).encode(),mtime=0))+b"\n")
for start in range(0,len(new),40):
    (root/f"decisions-{start:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in new[start:start+40]))
(root/"open-campaigns.json.gz.b64").write_bytes(base64.b64encode(gzip.compress(json.dumps(still,ensure_ascii=False).encode(),mtime=0))+b"\n")
put("decision-audit.json",dict(new_unique=len(new),opened_before=len(old),opened_after=len(still),
                              checked_exact_candidate_set=len(approved),new_known=0,
                              by_verdict=dict(Counter(r["verdict"] for r in new)),
                              by_rule=dict(Counter(r.get("disposition") or "regional_positive" for r in new)),
                              source_sha256={p:sha256((before/p).read_bytes()).hexdigest() for p in ["source-receipts.json.gz.b64","open-campaigns.json.gz.b64","history-audit.json","catalogue-native-rows.json.gz.b64"]}))
print(len(new),len(still))
