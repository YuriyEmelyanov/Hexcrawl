"""Find independent original project IDs for exact recent archive routes."""
from collections import defaultdict, Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone
from functools import partial
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

from kickstarter_wayback import project_url

def scan(candidate_paths, filename):
    hits=defaultdict(list)
    totals=Counter()
    with gzip.open(filename,"rt",encoding="utf-8") as source:
        for index,line in enumerate(source,1):
            try:
                envelope=json.loads(line)
                row=envelope.get("data",envelope)
                link=row["urls"]["web"]["project"]
            except (KeyError,ValueError,TypeError):
                totals["unusable"]+=1
                continue
            url=urlsplit(link)
            if url.path.rstrip("/") not in candidate_paths:
                continue
            route=project_url(urlunsplit((url.scheme,url.netloc,url.path.rstrip('/'),"","")))
            if route not in candidate_paths:
                continue
            native=row["id"]
            date=datetime.fromtimestamp(row["launched_at"],timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            if not isinstance(native,int) or native<=0 or not "2010-01-01"<=date<"2026-12-04":
                totals["out_of_scope"]+=1
                continue
            if row["state"] not in {"live","successful","failed","canceled","cancelled","suspended","purged"}:
                totals["nonpublic_state"]+=1
                continue
            category=row.get("category") or {}
            witness={"title":row["name"],"launch_utc":date,"canonical_url":urlunsplit((url.scheme,url.netloc,route,"","")),
                "source_category":category.get("slug") or category.get("name") or "",
                "inventory_source":str(filename),"source_row":index}
            hits[route].append((native,witness))
    with open(filename,"rb") as stream:
        digest=sha256()
        for block in iter(lambda:stream.read(2*1024*1024),b""):
            digest.update(block)
    return str(filename),hits, {"matched_routes":len(hits),"digest":digest.hexdigest(),"errors":dict(totals)}

work=Path(sys.argv[1])
files=list(map(Path,sys.argv[2:]))
rows=list(map(json.loads,(work/"archive-queue.ndjson").open()))
candidates={project_url(row["original_url"]) for row in rows
            if row.get("frame_native_id") is None and not row.get("expected_capture_sha256")}
records=defaultdict(list)
inputs={}
with ProcessPoolExecutor(max_workers=min(4,len(files))) as pool:
    for source,hits,facts in pool.map(partial(scan,candidates),files):
        inputs[source]=facts
        for route,rows in hits.items():
            records[route].extend(rows)
out=[]
counts=Counter()
for route, matches in sorted(records.items()):
    native_dates={(native,item["launch_utc"]) for native,item in matches}
    if len(native_dates)!=1:
        counts["route_native_id_or_date_disagrees"]+=1
        continue
    native,date=next(iter(native_dates))
    unique_witnesses=[dict(item) for item in {json.dumps(item,sort_keys=True):item for _,item in matches}.values()]
    out.append({"native_id":native,"canonical_url":matches[0][1]["canonical_url"],
                "inventory_witnesses":unique_witnesses,"previously_credited":False})
with (work/"new-recent-route-stock.ndjson").open("w") as stream:
    for row in out:
        print(json.dumps(row,ensure_ascii=False),file=stream)
(work/"full-inventory-route-audit.json").write_text(json.dumps({
    "candidate_route_count":len(candidates),"exact_route_id_and_date_rows":len(out),
    "conflicts":dict(counts),"inputs":inputs},ensure_ascii=False,indent=2)+"\n")
print({"candidate_routes":len(candidates),"matched":len(out),"conflicts":dict(counts)})
