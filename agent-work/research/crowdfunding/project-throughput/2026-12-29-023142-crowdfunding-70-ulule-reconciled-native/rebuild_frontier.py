"""Conservatively prepare the next Ulule wave from the reproduced known universe."""
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter
import gzip,json,re
p=Path(__file__).parent
universe={r["native_id"]:r for r in map(json.loads,gzip.open(p/"population-rebuilt.ndjson.gz","rt"))}
credited=set(json.loads((p/"population-credit-raw.json").read_text()))
pending=set()
for f in tuple(p.glob("ulule-compact-pending-queue-*.ndjson.gz")):
    with gzip.open(f,"rt") as s:pending.update(r["native_id"] for r in map(json.loads,s))
early_route=set()
early_ids=set()
def examine(x):
    if isinstance(x,list):
        for v in x: examine(v)
    elif isinstance(x,dict):
        on_ulule=False
        for k,v in x.items():
            if isinstance(v,str) and re.match(r"https?://(?:[\w-]+\.)?ulule\.com/",v):
                on_ulule=True
                route=urlsplit(v).path.strip("/").casefold()
                if route:early_route.add(route.removeprefix("projects/"))
            if isinstance(v,(list,dict)):examine(v)
        if on_ulule:
            for k in ("native_id","id","project_id"):
                if str(x.get(k,"")).isdigit():early_ids.add(int(x[k]))
for ref in json.loads((p/"early-ulule-archive-refs.json").read_text()):
    examine(json.loads((p/ref.replace("/","__")).read_text()))
for r in json.load(gzip.open(p/"early-platforms-results.json.gz","rt")):
    if r.get("platform")=="Ulule":early_route.add(r["native_route"].lower())
guarded=credited|pending|early_ids
out=[]
for i,r in universe.items():
    route=urlsplit(r["canonical_url"]).path.strip("/").casefold()
    if i in guarded or route in early_route or r["launch_utc"][:4]=="2010":continue
    out.append(r)
out.sort(key=lambda r:r["launch_utc"],reverse=True)
stats={"population":len(universe),"guarded_credited_in_population":len(credited&universe.keys()),"prior_queue_in_population":len(pending&universe.keys()),"shadowed_by_historical_ulule_routes":sum(urlsplit(r["canonical_url"]).path.strip("/").casefold() in early_route or i in early_ids for i,r in universe.items()),"outside_prior_queue_candidate_count":len(out),"by_year":dict(Counter(r["launch_utc"][:4] for r in out)),"one_aggregate_early_credit":"Individual attribution made conservatively: early Ulule annual author cards and all 2010 launches quarantined. No denominator change."}
(p/"new-frontier-audit.json").write_text(json.dumps(stats,indent=2)+"\n")
(p/"next-frontier.json").write_text(json.dumps([r["native_id"] for r in out],separators=(",",":"))+"\n")
with gzip.open(p/"next-frontier.ndjson.gz","wt") as f:
    for r in out:f.write(json.dumps(r,ensure_ascii=False)+"\n")
print(stats)
