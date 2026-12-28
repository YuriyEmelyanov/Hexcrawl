"""Find previously counted Kickstarter campaigns repeated in the late hosted review."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path

parser=argparse.ArgumentParser()
parser.add_argument("root",type=Path)
parser.add_argument("manifest",type=Path)
parser.add_argument("--flat",action="store_true")
args=parser.parse_args()
p=json.loads(args.manifest.read_text())
def read(ref):
    path=args.root/(ref.replace("/","__") if args.flat else ref)
    if ref.endswith(".gz"):
        with gzip.open(path,"rt",encoding="utf-8") as file:
            body=file.read()
    else:
        body=path.read_text()
    if ref.endswith(".ndjson"):
        return [json.loads(l) for l in body.splitlines() if l.strip()]
    return json.loads(body)
earlier=defaultdict(list)
verification=[]
for source in p["early_sources"]:
    records=read(source["path"])
    by_year=Counter()
    for i,r in enumerate(records,1):
        if isinstance(r,list):
            year,native,rule,*_=r
            if not isinstance(rule,str) or rule.startswith("U:"):
                continue
        else:
            rule=r.get("status",r.get("decision"))
            if not rule or not rule.startswith("W:"):
                continue
            year=r["launch_year"]
            native=r["native_id"]
        date=year if isinstance(year,int) else int(year)
        if not 2010<=date<=2026:
            raise ValueError(f"{source['path']} unexpected year at {i}")
        by_year[str(date)]+=1
        earlier[int(native)].append({"path":source["path"],"row":i,"rule":rule,"year":date,"checkpoint_ref":source["checkpoint"]})
    if source.get("by_year"):
        assert by_year==source["by_year"], (source["path"], by_year, source["by_year"])
    verification.append({"path":source["path"],"concluded_rows":sum(by_year.values()),"by_year":dict(sorted(by_year.items()))})
matches=[]
confirmed_hosted=set()
for ref in p["hosted_sources"]:
    for i,r in enumerate(read(ref),1):
        native=int(r["native_id"])
        assert native not in confirmed_hosted
        confirmed_hosted.add(native)
        year=datetime.fromisoformat(r["launch_utc"]).year
        candidates=[source for source in earlier[native] if source["year"]==year]
        if candidates:
            matches.append({"platform":"Kickstarter","native_id":native,"launch_year":year,"title":r["title"],
                            "repeat":{"path":ref,"row":i},"earlier_confirmed":candidates})
assert len(confirmed_hosted)==p["hosted_reported_total"]
result={"checked_last_hosted_unique_ids":len(confirmed_hosted),"confirmed_duplicate_count":len(matches),
    "counts_by_repeat_stage":dict(Counter(r["repeat"]["path"].split("/")[-2] for r in matches)),
    "source_verification":verification}
(args.manifest.parent/"repeat-credit-rows.ndjson").write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in matches))
(args.manifest.parent/"repeat-credit-summary.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
print(json.dumps({k:v for k,v in result.items() if k != "source_verification"},indent=2))
