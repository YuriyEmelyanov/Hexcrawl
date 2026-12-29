"""Reconcile saved credited counts to an explicit native Ulule index."""
from collections import defaultdict, Counter
import gzip,json
from urllib.parse import urlsplit
from pathlib import Path

p=Path(__file__).parent
def read(path):
    if path.suffix==".gz":
        with gzip.open(path,"rt") as s:return s.read()
    return path.read_text()
def materialized(ref):
    for root in (p,Path("batch70")):
        f=root/ref.replace("/","__")
        if f.exists():return f
    return None
def records(f):
    txt=read(f)
    if ".ndjson" in f.name:return [json.loads(x) for x in txt.split("\n") if x.strip()]
    d=json.loads(txt)
    return d if isinstance(d,list) else d.get("decisions",[])
def extract(refs, implicit=False):
    a=set()
    for ref in refs:
        f=materialized(ref)
        if f is None:continue
        for r in records(f):
            if not isinstance(r,dict) or str(r.get("platform","Ulule" if implicit else "")).lower()!="ulule":continue
            if (n:=r.get("native_id") or r.get("id")) is not None:a.add(int(n))
    return a
u={r["native_id"]:r for r in records(p/"population-rebuilt.ndjson.gz")}
rs=defaultdict(set)
for i,r in u.items():rs[urlsplit(r["canonical_url"]).path.strip("/")].add(i)
legacy=set(map(int,json.loads(read(p/"legacy-other-credited-native.json.gz"))["Ulule"]))
early=[r for r in records(p/"early-platforms-results.json.gz") if r.get("platform")=="Ulule" and r.get("verdict")=="excluded"]
exact_early={i for r in early for i in rs[r["native_route"]] if u[i]["launch_utc"][:4]==str(r["verified_launch_year"])}
legacy_extra=extract(json.loads((p/"pre-v6-extra-refs.json").read_text()),True)
old=extract(json.loads((p/"older-credit-refs.json").read_text()))
new=set()
chain=json.loads((p/"chain.json").read_text())["chain"]
mismatches=[]
for s in chain:
    count=(s["counts"] or {}).get("Ulule") if isinstance(s["counts"],dict) else None
    if not count:continue
    ix=extract(s["decisions"])
    if len(ix)!=count:mismatches.append([s["ref"],count,len(ix)])
    new|=ix
covered=legacy|legacy_extra|old|new|exact_early
all_routes={r["native_route"] for r in early}
unreconciled=set(u)-covered
outside=covered-u.keys()
info={"from_early_archive":len(legacy), "before_archive_exact_route":len(exact_early), "before_archive_verified_count":len(early),"pre_v6_reviewer_native":len(legacy_extra),"v6_through_queue_definition":len(old),"after_queue_definition":len(new),
      "credited_union_exact":len(covered),"inside_population":len(covered&u.keys()),"credited_outside_reproduced_population":len(outside),"outside_ids":sorted(outside),"mismatched_later_stages":mismatches,
      "unreconciled_within_population":len(unreconciled),"unreconciled_by_year":dict(Counter(u[i]["launch_utc"][:4] for i in unreconciled)),"recorded_reviewed":48190,
      "missing_exact_before_archive_routes":[r["native_route"] for r in early if not (rs[r["native_route"]]&exact_early)]}
(p/"full-reconciliation-audit.json").write_text(json.dumps(info,ensure_ascii=False,indent=2)+"\n")
(p/"population-credit-raw.json").write_text(json.dumps(sorted(covered)))
print(info)
