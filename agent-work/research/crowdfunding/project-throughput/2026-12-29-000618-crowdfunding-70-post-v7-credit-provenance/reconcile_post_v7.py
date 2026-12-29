"""Cross-check only credited Kickstarter decisions after the saved v7 baseline."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
from datetime import datetime, timezone

parser=argparse.ArgumentParser()
parser.add_argument("root",type=Path)
parser.add_argument("manifest",type=Path)
parser.add_argument("--flat",action="store_true")
args=parser.parse_args()
p=json.loads(args.manifest.read_text())
def data(ref):
    path=args.root/(ref.replace("/","__") if args.flat else ref)
    if ref.endswith(".gz"):
        with gzip.open(path,"rt",encoding="utf-8") as file:
            body=file.read()
    else:
        body=path.read_text()
    if "ndjson" in ref:
        return [json.loads(l) for l in body.splitlines() if l.strip()]
    return json.loads(body)
def utc_day(value):
    dt=datetime.fromisoformat(value)
    if dt.tzinfo is None:
        return dt.date()
    return dt.astimezone(timezone.utc).date()

early={}
for source in p["earlier_confirmed_ledger_manifest"]["early_sources"]:
    counts=Counter()
    for i,r in enumerate(data(source["path"]),1):
        if isinstance(r,list):
            year,native,rule,*_=r
            if not isinstance(rule,str) or rule.startswith("U:"):
                continue
            original_epoch=None
        else:
            rule=r.get("status",r.get("decision"))
            if not rule or not rule.startswith("W:"):
                continue
            year=r["launch_year"]
            native=r["native_id"]
            original_epoch=r.get("year_anchor_epoch")
        counts[str(year)]+=1
        assert int(native) not in early
        early[int(native)]={"path":source["path"],"row":i,"rule":rule,"year":int(year),
             "launch_epoch":original_epoch,"checkpoint_ref":source["checkpoint"]}
    if source.get("by_year"):
        assert counts==source["by_year"]
applied={}
for ref in p["already_published_corrections"]:
    for r in data(ref):
        if r["platform"]=="Kickstarter":
            key=(r["duplicate_ref"],r["duplicate_row"])
            applied[key]=int(r["native_id"])
counts=Counter()
matches, date_holds, skipped = [], [], []
verified_stages=[]
seen_credit_rows=set()
for stage in p["post_v7_stages"]:
    read_n=0
    for ref in stage["decision_refs"]:
        for i,r in enumerate(data(ref),1):
            assert (ref,i) not in seen_credit_rows
            seen_credit_rows.add((ref,i));read_n+=1
            if r.get("platform")!="Kickstarter":raise ValueError((ref,i,"platform mismatch"))
            native=int(r["native_id"])
            first=early.get(native)
            if not first:
                continue
            later={"path":ref,"row":i,"checkpoint_ref":stage["summary_ref"]}
            candidate={"platform":"Kickstarter","native_id":native,"title":r.get("title"),
                       "launch_utc":r.get("launch_utc"),"earlier_confirmed":first,"repeat":later}
            if (ref,i) in applied:
                assert applied[(ref,i)]==native
                skipped.append(candidate);continue
            if not r.get("launch_utc"):
                date_holds.append(candidate);continue
            year=utc_day(r["launch_utc"]).year
            epoch=first["launch_epoch"]
            if year!=first["year"]:
                date_holds.append(candidate);continue
            if epoch and datetime.fromtimestamp(int(epoch),timezone.utc).date()!=utc_day(r["launch_utc"]):
                date_holds.append(candidate);continue
            matches.append(candidate)
            counts[stage["summary_ref"]]+=1
    assert stage["reported_kickstarter_increment"]==read_n,(stage["summary_ref"],read_n)
    verified_stages.append({"summary_ref":stage["summary_ref"],"read_reported_credit_rows":read_n})
results={"prior_lettered_credit_rows":len(early),"verified_post_v7_credit_rows":len(seen_credit_rows),
    "post_v7_stages":len(verified_stages),"additional_exact_repeated_credits":len(matches),
    "matched_native_ids":len({r["native_id"] for r in matches}),
    "already_removed_rows":len(skipped),"date_evidence_holds":len(date_holds),
    "counts_by_stage":dict(counts),"verified_stages":verified_stages}
args.manifest.parent.joinpath("post-v7-repeat-rows.ndjson").write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in matches))
args.manifest.parent.joinpath("post-v7-repeat-holds.json").write_text(json.dumps(date_holds,ensure_ascii=False,indent=2)+"\n")
args.manifest.parent.joinpath("post-v7-repeat-summary.json").write_text(json.dumps(results,ensure_ascii=False,indent=2)+"\n")
print(json.dumps({k:v for k,v in results.items() if k not in ("counts_by_stage","verified_stages")},ensure_ascii=False,indent=2))
