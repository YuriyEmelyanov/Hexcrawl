"""Reconcile paginated public catalogue records with the historic denominator and decisions."""
import argparse
import base64
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from game_on_scope import alias, evidence, norm

root=Path(__file__).parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--preview",action="store_true")
args=parser.parse_args()
def load(path):
    return json.loads(path.read_bytes())
def put(name,value):
    (root/name).write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")
def pack(name,value):
    (root/name).write_bytes(base64.b64encode(gzip.compress(value,mtime=0))+b"\n")
historical=load(root/"history-audit.json")
prior={int(i):rows for i,rows in historical["raw_credit_refs"].items()}
assert len(prior)==40 and historical["removed_duplicate_credits"]==4
catalog=[]
catalog_pages=[]
for file in sorted((root/"game-on-catalogue-snapshot").glob("*.json")):
    contents=load(file)
    catalog_pages.append(dict(offset=int(file.stem),sha256=sha256(file.read_bytes()).hexdigest(),
                              rows=len(contents.get("datas") or []),success=bool(contents.get("success"))))
    catalog.extend(contents.get("datas") or [])
catalogue_by_id=defaultdict(list)
aliases=defaultdict(set)
def key(s):
    return " ".join(re.findall(r"\w+",norm(s)))
for row in catalog:
    i=int(row["id"])
    catalogue_by_id[i].append(row)
    title=key(row.get("name",""))
    if title:
        aliases[title].add(i)
capture_rows=[load(path) for path in sorted((root/"project-pages").glob("*.json")) if path.stem.isdigit()]
curated=load(root/"approved-automatic.json")
regional=load(root/"regional-evidence.json")
regional_by_id={r["native_id"]:r for r in regional}
manual={}
if (root/"manual-evidence.tsv").exists():
    for line in (root/"manual-evidence.tsv").read_text().splitlines():
        ident,rule,subject,proof=line.split("\t")
        manual[int(ident)]=(rule,norm(subject),norm(proof))
cutoff=datetime(2026,12,4,tzinfo=timezone.utc)
denom_end=datetime(2020,1,19,12,29,28,tzinfo=timezone.utc)
decision=[]
deferred=[]
confirmed=[]
candidate=[]
receipt=[]
for r in capture_rows:
    i=r["native_id"]
    body=r.get("paragraphs",[])
    date=datetime.fromisoformat(r["launch_utc"]) if r.get("launch_utc") else None
    outcome=r.get("observed_outcome")
    stage_original=r.get("phase")==["campaign"]
    same_title=key(r.get("observed_title",""))==key(r["catalogue_title"])
    once=len({(c["url_token"],key(c["name"]),c["type"]["key"]) for c in catalogue_by_id[i]})==1
    conflict=bool(aliases[key(r["catalogue_title"])]-{i})
    secondary=bool(alias.search(norm(" ".join([r["catalogue_title"],r["catalogue_pitch"],*body[:8]]))))
    successr=r.get("catalogue_success_rate")
    if not (r.get("status")==200 and date and stage_original and same_title and once and outcome in {"closed","canceled","active"} and "sha256" in r):
        status="original_identity_phase_or_date_unproved"
    elif date>=cutoff:
        status="after_scope_cutoff"
    elif conflict or secondary:
        status="possible_alias_or_secondary_phase"
    else:
        identity=dict(platform="Game On Tabletop",native_id=i,launch_utc=r["launch_utc"],title=r["catalogue_title"],
                      canonical_url=r["source_url"],source_sha256=r["sha256"],campaign_phase="campaign",outcome=outcome)
        if date>denom_end or (outcome=="canceled") or (outcome=="closed" and successr is not None and successr<100):
            proof="started_after_baseline_funded_count_snapshot" if date>denom_end else "documented_canceled_or_below_goal_outcome_disjoint_from_success_total"
            confirmed.append(dict(identity,independence_from_seed=proof,success_rate_percent=successr))
        if i in prior:
            status="historical_exact_verdict"
        else:
            result=evidence(r)
            status="held_required_scope_evidence"
            if i in manual:
                rule,witness,proof=manual[i]
                fields=[("catalogue_title",0,r["catalogue_title"]),("catalogue_pitch",0,r["catalogue_pitch"])]
                fields.extend(("author_story",j,x) for j,x in enumerate(body,1))
                fields.extend(("rewards",j,x) for j,x in enumerate(r.get("rewards",[]),1))
                choices=[(x,y) for x in fields for y in fields if x!=y and x[2]!=y[2] and witness in norm(x[2]) and proof in norm(y[2])]
                assert choices, i
                result=(rule,*choices[0])
            if result:
                kind,subject,proof=result
                candidate.append([i,r["catalogue_title"],kind,subject[2][:135],proof[2][:135]])
            if i in regional_by_id and regional_by_id[i].get("verified_qualified"):
                decision.append(dict(identity,verdict="included",regional_evidence=regional_by_id[i]))
                status="reviewed"
            elif result and (i in curated or i in manual):
                kind,subject,proof=result
                def loc(x):
                    return dict(field=x[0],paragraph_1based=x[1],excerpt=x[2][:230])
                decision.append(dict(identity,verdict="excluded",rule=kind,author_product=loc(subject),author_corroboration=loc(proof)))
                status="reviewed"
    receipt.append(dict(native_id=i,status=status,source_url=r["source_url"],
                        catalogue_file=r["catalogue_file"],source_sha256=r.get("sha256")))
    if status not in {"reviewed","historical_exact_verdict","after_scope_cutoff"}:
        deferred.append(dict(native_id=i,status=status,title=r["catalogue_title"],canonical_url=r["source_url"]))
if args.preview:
    for row in candidate:
        print(*(str(x).replace("\t"," ") for x in row),sep="\t")
    print("counts",len(catalogue_by_id),len(capture_rows),len(confirmed),len(candidate),Counter(r["status"] for r in receipt))
    raise SystemExit
assert len(decision)==len({r["native_id"] for r in decision})
assert len(confirmed)==len({r["native_id"] for r in confirmed})
assert not {r["native_id"] for r in decision} & prior.keys()
population_ids={r["native_id"] for r in confirmed}
extra_reviewed={r["native_id"] for r in decision if r["native_id"] not in population_ids}
assert extra_reviewed <= {r["native_id"] for r in capture_rows if r.get("launch_utc") and datetime.fromisoformat(r["launch_utc"])<=denom_end}
old_floor=203
counts=Counter(r["status"] for r in receipt)
put("population-update.json",dict(platform="Game On Tabletop",previous_minimum=old_floor,
     new_minimum=old_floor+len(confirmed),new_known=len(confirmed),
     seed_snapshot="2020-01-19T12:29:28Z",
     seed_source="agent-work/research/crowdfunding/2026-12-20-161543-gameontabletop-2019-commoncrawl.json",
     proof="A post-snapshot launch or a verified canceled/below-goal outcome is disjoint from the historical funded-campaign total.",
     identity_rows="population-additions.ndjson.gz.b64",by_year=dict(Counter(r["launch_utc"][:4] for r in confirmed))))
for start in range(0,len(decision),45):
    (root/f"decisions-{start:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in decision[start:start+45]))
pack("population-additions.ndjson.gz.b64","".join(json.dumps(r,ensure_ascii=False)+"\n" for r in confirmed).encode())
pack("source-receipts.json.gz.b64",json.dumps(receipt,ensure_ascii=False).encode())
pack("open-campaigns.json.gz.b64",json.dumps(deferred,ensure_ascii=False).encode())
pack("catalogue-pages.json.gz.b64",json.dumps(catalog_pages,ensure_ascii=False).encode())
put("decision-audit.json",dict(catalogue_rows=len(catalog),catalogue_unique=len(catalogue_by_id),author_pages=len(capture_rows),reviewed=len(decision),new_known=len(confirmed),historical_duplicate_adjustment=-4,by_disposition=dict(counts),approved_candidate_count=len(curated),manual_count=len(manual),unverified_catalogue_ids=sorted(catalogue_by_id.keys()-{r["native_id"] for r in receipt})))
print(len(decision), len(confirmed), counts)
