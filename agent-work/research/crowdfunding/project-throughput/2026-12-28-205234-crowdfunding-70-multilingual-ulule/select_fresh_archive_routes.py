"""Form a new comparison queue without revisiting archived campaign routes already used."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys

root=Path(sys.argv[1])
stage=Path(sys.argv[2])
output=stage/"compare-untouched"
reports=[root/"next82",root/"next83",root/"next84"]
used=set()
for folder in reports+[stage]:
    for path in folder.glob("analyzed-priority-warc-*.ndjson.gz"):
        with gzip.open(path,"rt") as source:
            used.update(row["route"] for row in map(json.loads,source))
    for path in folder.glob("original-warcs-*.ndjson"):
        if folder==stage:
            continue
        with path.open() as source:
            used.update(row["route"] for row in map(json.loads,source))
    if folder==stage:
        with (folder/"overlap-cursor.ndjson").open() as source:
            used.update(row["route"] for row in map(json.loads,source))
previous_map=json.loads((root/"next83/compare-route-join/stock-route-crosswalk.json").read_text())
counts=Counter()
with (output/"overlap-cursor.ndjson").open("w") as stream:
    with (root/"next83/new-comparison-routes.ndjson").open() as source:
        for row in map(json.loads,source):
            route=row["route"]
            if route in used:
                counts["covered_by_prior_or_current_route_queue"]+=1
                continue
            if previous_map.get(route,{}).get("status") in {"already_credited","native_route_conflict"}:
                counts["closed_or_conflicting_prior_identity"]+=1
                continue
            counts["fresh_to_reconcile"]+=1
            print(json.dumps(row,ensure_ascii=False),file=stream)
(output/"fresh-routing-audit.json").write_text(json.dumps(counts,indent=2)+"\n")
print(counts,flush=True)
