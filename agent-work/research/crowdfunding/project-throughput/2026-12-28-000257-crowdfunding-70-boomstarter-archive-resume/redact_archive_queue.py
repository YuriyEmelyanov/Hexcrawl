"""Remove URL query/fragment records from archived continuation shard copies."""
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

old, destination = map(Path, sys.argv[1:3])
destination.mkdir(parents=True, exist_ok=True)
removed = 0
for path in sorted(old.glob("unattempted-native-captures-*.ndjson.gz")):
    with gzip.open(path,"rt") as source:
        rows=list(map(json.loads,source))
    safe=[r for r in rows if not urlsplit(r["original_url"]).query and not urlsplit(r["original_url"]).fragment]
    removed+=len(rows)-len(safe)
    content="".join(json.dumps(r,ensure_ascii=False)+"\n" for r in safe)
    (destination/path.name).write_bytes(gzip.compress(content.encode(),mtime=0))
cursor=json.loads((old/"native-archive-cursor.json").read_text())
cursor["remaining_routes_before_url_safety_filter"]=cursor["remaining_routes"]
cursor["remaining_routes"]-=removed
cursor["query_or_fragment_routes_excluded"]=removed
cursor["url_safety_scope"]="The live continuation accepts only query-free publicly archived canonical project addresses."
(destination/"native-archive-cursor.json").write_text(json.dumps(cursor,ensure_ascii=False,indent=2)+"\n")
print(removed,cursor["remaining_routes"])
