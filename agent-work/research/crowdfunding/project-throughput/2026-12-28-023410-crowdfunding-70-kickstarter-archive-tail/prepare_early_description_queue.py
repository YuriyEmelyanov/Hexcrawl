"""Reconcile recent public CDX windows to the frozen earlier archive queues."""
from collections import Counter
import json
from pathlib import Path
import sys
from kickstarter_wayback import index_rows,project_url,route_index

folder=Path(sys.argv[1])
seen=set()
for stage,file in ((folder,"archive-queue.ndjson"),(folder.parent/"next52","archive-queue.ndjson"),
                   (folder.parent/"next51","replay-queue.ndjson")):
    with (stage/file).open() as source:
        for record in map(json.loads,source):
            route=project_url(record["original_url"])
            if route:
                seen.add(route)
for path in sorted((folder/"cdx").glob("ks-description-cdx-*.json")):
    seen.update(project_url(record["original_url"]) for record in index_rows(path))
aliases,excluded=route_index(folder/"route-stock.ndjson")
audit={}
selected={}
rejected=Counter()
for path in sorted((folder/"cdx-early").glob("ks-description-cdx-*.json")):
    valid=list(index_rows(path))
    try:
        json.loads(path.read_text())
        response_complete=True
    except json.JSONDecodeError:
        response_complete=False
    audit[path.name]={"valid_index_lines":len(valid),"complete_response":response_complete}
    for record in valid:
        route=project_url(record["original_url"])
        if route in seen or route in excluded:
            rejected["route_in_existing_archive_inventory_or_reviewed"]+=1
            continue
        if route in selected:
            rejected["repeated_new_route"]+=1
            if selected[route]["capture"]<=record["capture"]:
                continue
        ids=aliases.get(route,set())
        record.update(frame_native_id=next(iter(ids)) if len(ids)==1 else None)
        selected[route]=record
rows=sorted(selected.values(),key=lambda r:(r["frame_native_id"] is None,r["capture"],r["original_url"]))
with (folder/"next-capture-queue.ndjson").open("w") as out:
    for row in rows:
        print(json.dumps(row),file=out)
print(json.dumps({"new_safe_routes":len(rows),"non_overlapping_with_inventory_routes":len(seen),
                  "known_ids_if_in_existing_route_frame":sum(r["frame_native_id"] is not None for r in rows),
                  "rejected":dict(rejected),"sources":audit},indent=2))
