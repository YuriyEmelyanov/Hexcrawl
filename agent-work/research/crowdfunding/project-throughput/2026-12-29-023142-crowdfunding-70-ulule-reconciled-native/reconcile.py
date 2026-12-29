"""Reconcile the pinned Ulule pending queue against explicit disposition ledgers."""
import argparse, gzip, hashlib, json
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit
import re, unicodedata

def lines(p):
    op = gzip.open if p.suffix == ".gz" else open
    with op(p,"rt",encoding="utf-8") as f:
        yield from (json.loads(l) for l in f if l.strip())

def name(x):
    return " ".join(re.findall(r"[^\W_]+",unicodedata.normalize("NFKC",x or "").casefold()))

def route(r):
    return urlsplit(r.get("canonical_url") or r.get("url") or "").path.strip("/").casefold()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--append-credit-list",type=Path)
    args=parser.parse_args()
    p=Path(__file__).parent
    q=json.loads((p/"queue-manifest.json").read_text())
    rows={}
    routes=defaultdict(set)
    signatures=defaultdict(set)
    for shard in q["compact_pending_schedule"]:
        f=p/shard["file"]
        assert hashlib.sha256(f.read_bytes()).hexdigest()==shard["sha256_gzip"]
        for r in lines(f):
            i=r["native_id"]
            assert i not in rows
            rows[i]=r
            if (rte:=route(r)):routes[rte].add(i)
            if (t:=name(r.get("title"))) and (d:=name(r.get("pitch"))): signatures[t,d].add(i)
    assert len(rows)==q["rows"]
    tried=set()
    for s in ["batch72/live","batch72/live2a","batch72/live2b"]:
        tried|=set(json.loads((Path(s)/"attempted-ids.json").read_text()))
    assert len(tried)==3004
    exclusions=set()
    records={}
    file_list=sorted(Path("batch70").glob("*decisions*.ndjson*"))+sorted(Path("batch72/live3").glob("decisions-*.ndjson"))
    if args.append_credit_list:
        file_list += [Path(f) for f in json.loads(args.append_credit_list.read_text())]
    for f in file_list:
        if f.suffix not in {".gz",".ndjson",".json"}:continue
        n=0
        try:
            if f.suffix==".json":
                data=json.loads(f.read_text()); rs=(data if isinstance(data,list) else data.get("decisions",[]))
            else:rs=lines(f)
            for r in rs:
                if not isinstance(r,dict) or str(r.get("platform","")).lower()!="ulule":continue
                try:i=int(r["native_id"])
                except (KeyError,ValueError,TypeError):continue
                exclusions.add(i);n+=1
                if (rte:=route(r)): routes[rte].add(i)
                t=name(r.get("title"));d=name(r.get("pitch") or r.get("archived_creator_summary"))
                if t and d:signatures[t,d].add(i)
        except (ValueError, OSError):
            if args.append_credit_list and str(f).startswith("batch73"):raise
        if n:records[str(f)]=n
    aliases=set()
    for vals in (*routes.values(),*signatures.values()):
        if len(vals)>1:aliases.update(vals)
    remaining=[r for i,r in rows.items() if i not in exclusions|aliases|tried]
    for fn,data in {"inventory.json":remaining,"fresh-ids.json":[r["native_id"] for r in remaining],"guard-audit.json":{
        "queue":len(rows),"overlap_historical_requests":len(rows.keys()&tried),"local_decision_ids_in_queue":len(rows.keys()&exclusions),
        "alias_quarantine_in_queue":len(rows.keys()&aliases),"candidate_count":len(remaining),
        "by_year":dict(Counter(r["launch_utc"][:4] for r in remaining)),"decision_sources":records,
        "disposition":"working_inventory_only_until_cumulative_checkpoint_guard_verified"}}.items():
        (p/fn).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
    print(len(remaining),Counter(r["launch_utc"][:4] for r in remaining))

if __name__=="__main__":
    main()
