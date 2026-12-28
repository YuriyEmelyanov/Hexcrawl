"""Find independent archival HTML for exact uncredited native Ulule project routes."""
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit
import commoncrawl_index_ranges as cdx

folder=Path(sys.argv[1])
with gzip.open(folder/"prior-replay-cache.json.gz","rt") as source:
    replay=json.load(source)
with gzip.open(folder/"legacy-other-credited-native.json.gz","rt") as source:
    history=json.load(source)
closed={str(n) for p,n in replay["native_keys"] if p=="Ulule"}|{str(n) for n in history.get("Ulule", [])}
def key(url):
    parsed=urlsplit(url)
    if parsed.hostname not in {"www.ulule.com","fr.ulule.com","en.ulule.com","ulule.com"}:
        return None
    parts=parsed.path.strip("/").split("/")
    return parts[0].lower() if len(parts)==1 and parts[0] else None
candidates=defaultdict(set)
for path in map(Path,sys.argv[2:]):
    for record in map(json.loads,path.open()):
        native=str(record.get("native_id") or "")
        if native and native not in closed and (route:=key(record.get("canonical_url") or "")):
            candidates[route].add((native,record["launch_utc"][:10]))
good={k:next(iter(v)) for k,v in candidates.items() if len(v)==1}
def ulule_rule(item):
    surt, record=item
    if record.get("status")!="200" or record.get("mime") not in {"text/html","application/xhtml+xml"}:
        return None
    fields=("filename","offset","length","digest","url","timestamp","mime")
    if not all(record.get(f) for f in fields):
        return None
    route=key(record["url"])
    if route not in good:
        return None
    native,launched=good[route]
    if record["timestamp"][:8]<launched.replace("-",""):
        return None
    return {**{k:record[k] for k in fields},"route":route,"suffix":"",
            "native_id":native,"expected_launch_date":launched,"surt":surt}
cdx.rule=ulule_rule
target=folder/"ulule-public-index"
target.mkdir(exist_ok=True)
work=[("CC-MAIN-2018-51","com,ulule)"),("CC-MAIN-2022-05","com,ulule)"),
      ("CC-MAIN-2018-43","com,ulule,fr)"),("CC-MAIN-2022-05","com,ulule,fr)")]
def read(item):
    collection,domain=item
    dest=target/domain.strip(")")
    dest.mkdir(exist_ok=True)
    cdx.capture(collection,dest,domain,"/")
with ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(read,work))
sources=[json.loads(path.read_text()) for path in sorted(target.glob("*/*audit.json"))]
routes=defaultdict(list)
for path in sorted(target.glob("*/*-captures.ndjson")):
    for row in map(json.loads,path.open()):
        routes[row["route"]].append(row)
with (folder/"ulule-joined-public-cursor.ndjson").open("w") as stream:
    for route,rows in sorted(routes.items()):
        best=max(rows,key=lambda x:x["timestamp"])
        print(json.dumps(best,ensure_ascii=False),file=stream)
(folder/"ulule-public-index-audit.json").write_text(json.dumps({
    "inventoried_candidate_routes":len(good),"archive_joined_routes":len(routes),
    "captures":sum(map(len,routes.values())),"sources":sources
},ensure_ascii=False,indent=2)+"\n")
