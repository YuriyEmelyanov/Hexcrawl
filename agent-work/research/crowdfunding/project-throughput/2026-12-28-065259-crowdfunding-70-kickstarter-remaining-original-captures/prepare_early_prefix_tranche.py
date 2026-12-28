"""Select original 2010–2018 snapshots without revisiting attempted captures."""
from collections import Counter
import json
from hashlib import sha256
from pathlib import Path
import sys
from kickstarter_wayback import index_rows,project_url

root, out, listing, *history = map(Path,sys.argv[1:])
def read(file):
    if file.exists():
        for line in file.open():
            if line.endswith("\n"):
                yield json.loads(line)

blocked_pairs={(r["capture"],r["original_url"])
               for file in history for r in read(file)}
blocked_routes={project_url(r["original_url"]) for r in read(root/"archive-queue.ndjson")}
requests=list(read(listing/"partitioned-transport.ndjson"))
known={}
sizes=Counter()
prefixes=[]
for record in requests:
    path=listing/record["file"]
    if not path.exists():
        continue
    assert sha256(path.read_bytes()).hexdigest()==record["downloaded_body_sha256"]
    prefixes.append(record["prefix"])
    for row in index_rows(path):
        url=project_url(row["original_url"])
        sizes["complete_catalogue_rows"]+=1
        if not "2010" <= row["capture"][:4] <= "2018":
            sizes["outside_capture_dates"]+=1
            continue
        if (row["capture"],row["original_url"]) in blocked_pairs or url in blocked_routes:
            sizes["existing_queue_or_capture"]+=1
            continue
        if url not in known or row["capture"] < known[url]["capture"]:
            known[url]=dict(row,frame_native_id=None)
with (out/"unjoined-cdx-index.ndjson").open("w") as stream:
    for row in known.values():
        print(json.dumps(row,ensure_ascii=False),file=stream)
sizes["distinct_unmatched_available_routes"]=len(known)
(out/"early-cdx-audit.json").write_text(json.dumps({
    "requests":requests,"prefixes_available":prefixes,"raw_source_counts":dict(sizes),
    "previous_attempt_inputs":[str(path) for path in history],
    "rule":"CDX public original creator paths. Only complete records; locators do not count as launch identity or classification.",
},ensure_ascii=False,indent=2)+"\n")
print(dict(sizes))
