"""Conservatively hold matches documented in older verdicts or signed campaign registers."""
import gzip
import json
from pathlib import Path
import sys
import reconcile

def objects(value):
    if isinstance(value,dict):
        yield value
        for nested in value.values():
            if isinstance(nested,(list,dict)):
                yield from objects(nested)
    elif isinstance(value,list):
        for item in value:
            yield from objects(item)

root = Path(sys.argv[1])
folder = Path(sys.argv[2])
campaigns = root / "agent-work/research/crowdfunding"
native, routes = {}, {}
paths = [*campaigns.glob("project-throughput/2026-12-22*/verdicts.json*"),
         *campaigns.glob("project-throughput/2026-12-22*/*decisions.json*"),
         *campaigns.glob("final-2026-12-23/campaign-register-*.json")]
for path in sorted(paths):
    for row in objects(reconcile.read(path)):
        if row.get("platform","Kickstarter").lower() != "kickstarter":
            continue
        status = row.get("status", "")
        if isinstance(status,str) and status.lower().startswith(("u:","unresolved","hold","pending")):
            continue
        key = row.get("native_id") or row.get("project_id")
        if isinstance(key, (int,str)) and str(key).isdigit():
            native[int(key)] = path.relative_to(root).as_posix()
        url = row.get("canonical_url") or row.get("url") or row.get("source_url") or ""
        if isinstance(url,str) and "kickstarter.com/" in url:
            _, route = reconcile.route(("Kickstarter", key), url)
            if route:
                routes[route] = path.relative_to(root).as_posix()
hits = {}
rows = list(map(json.loads,gzip.open(folder/"indexed-archive-creator-links.ndjson.gz","rt")))
for extra in sys.argv[3:]:
    rows.extend(map(json.loads,Path(extra).open()))
for row in rows:
    n = row["native_id"]
    _,route = reconcile.route(("Kickstarter",n),row["canonical_url"])
    if n in native or route in routes:
        hits[n] = native.get(n) or routes[route]
(folder/"historical-exact-holds.json").write_text(json.dumps(hits,indent=2)+"\n")
print(len(paths),len(native),len(routes),len(hits))
