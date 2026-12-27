"""Pack exact reviewed product evidence and a durable resume position."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys
import re

root=Path(sys.argv[1])
directory=sys.argv[2]
prior=sys.argv[3]
pages={r["source_url"]:r for r in map(json.loads,(root/"creator-pages.ndjson").open())}
requests=list(map(json.loads,gzip.open(root/"priority-tranche.ndjson.gz","rt")))
accepted={r["publisher_link"] for r in map(json.loads,(root/"kickstarter-publisher-cursor-decisions.ndjson").open())}
counts=Counter()
records=[]
for req in requests:
    url=req["publisher_link"]
    row=pages.get(url,{})
    flag=row.get("status","not_yet_requested")
    counts[flag]+=1
    if row.get("http") is not None:
        counts["http_"+str(row["http"])]+=1
    records.append({**req,**{k:row[k] for k in ("status","http","final_url","head_and_page_prefix_sha256") if k in row},
                    "status":flag})

def packed(name,rows):
    (root/name).write_bytes(gzip.compress("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows).encode(),mtime=0))

packed("creator-fetch-cursor.ndjson.gz",records)
packed("accepted-publisher-metadata.ndjson.gz",[pages[u] for u in sorted(accepted&pages.keys())])
hold_rows=list(map(json.loads,(root/"kickstarter-publisher-cursor-unresolved.ndjson").open()))
for start in range(0,len(hold_rows),1000):
    packed(f"publisher-unresolved-{start}.ndjson.gz",hold_rows[start:start+1000])
priority=json.loads((root/"priority-audit.json").read_text())
fetch = {
    "source":directory+"/priority-tranche.ndjson.gz",
    "prior_checkpoint_cursor":prior+"/creator-fetch-cursor.ndjson.gz",
    "requested_unique":len(requests),"attempted_unique":len(pages),
    "next_unattempted_from_selection":counts["not_yet_requested"],
    "next_unattempted_from_saved_archive_urls":priority["screened_new_distinct_eligible"]-len(pages),
    "transport_counts":counts,"operational_status":"success" if len(pages)==len(requests) else "partial_saved",
}
(root/"creator-fetch-audit.json").write_text(json.dumps(fetch,indent=2)+"\n")
checks=json.loads((root/"material-checks.json").read_text())
checks["unresolved_corpus"]=[directory+"/"+f.name for f in sorted(root.glob("publisher-unresolved-*.ndjson.gz"))]
checks["archived_native_index_ref"]=prior+"/inputs.json"
(root/"material-checks.json").write_text(json.dumps(checks,indent=2,ensure_ascii=False)+"\n")
