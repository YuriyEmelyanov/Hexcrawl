"""Pack only audit data needed to reproduce archive-link decisions."""
import gzip
import json
from pathlib import Path
import sys

root=Path(sys.argv[1])

def write(name,raw):
    (root/name).write_bytes(gzip.compress(raw,mtime=0))

write("legacy-credit-matches.ndjson.gz",(root/"legacy-credit-matches.ndjson").read_bytes())
write("kickstarter-archive-publisher-unresolved.ndjson.gz",(root/"kickstarter-archive-publisher-unresolved.ndjson").read_bytes())
write("historical-exact-holds.json.gz",(root/"historical-exact-holds.json").read_bytes())
for name in ("accepted-publisher-metadata", "creator-fetch-cursor"):
    dataset=[]
    accepted = {r["publisher_link"] for r in map(json.loads,(root/"kickstarter-archive-publisher-decisions.ndjson").open())}
    cursor = []
    for line in (root/"creator-pages.ndjson").open():
        row=json.loads(line)
        if name=="accepted-publisher-metadata":
            if row["source_url"] in accepted:
                dataset.append(line)
        else:
            cursor.append({k:row[k] for k in ("source_url","status","http","final_url","head_and_page_prefix_sha256") if k in row})
    if name=="creator-fetch-cursor":
        dataset = [json.dumps(row,ensure_ascii=False)+"\n" for row in cursor]
    write(name+".ndjson.gz","".join(dataset).encode())
rows = list(map(json.loads,gzip.open(root/"indexed-archive-creator-links.ndjson.gz","rt")))
for pos in range(0,len(rows),3500):
    write("indexed-archive-creator-links-"+str(pos)+".ndjson.gz",("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows[pos:pos+3500])).encode())
