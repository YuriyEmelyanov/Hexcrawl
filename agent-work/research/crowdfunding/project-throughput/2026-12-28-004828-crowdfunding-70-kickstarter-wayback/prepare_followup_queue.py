"""Preserve unattempted canonical routes from disjoint portions of public CDX windows."""
import json
from pathlib import Path
import sys
from kickstarter_wayback import index_rows,project_url,route_index

root,probe,out=map(Path,sys.argv[1:4])
past={project_url(row["original_url"])
      for file in root.glob("ks-cdx-*.json") for row in index_rows(file)}
aliases,closed=route_index(probe/"route-stock.ndjson")
all_remaining={}
windows={}
for path in sorted(probe.glob("ks-cdx-*.json")):
    rows=list(index_rows(path))
    new=[row for row in rows if project_url(row["original_url"]) not in past]
    try:
        json.loads(path.read_text())
        response_complete=True
    except json.JSONDecodeError:
        response_complete=False
    windows[path.name]={"complete_index_rows":len(rows),"new_compared_to_previous_paths":len(new),
                        "complete_index_json_response":response_complete}
    for row in new:
        route=project_url(row["original_url"])
        if route in closed:
            continue
        native=next(iter(aliases[route])) if route in aliases else None
        all_remaining.setdefault(route,{**row,"frame_native_id":native})
def priority(entry):
    early=entry["capture"]<"20190101000000"
    return (not early,entry["frame_native_id"] is None,entry["capture"],entry["original_url"])
selected=sorted(all_remaining.values(),key=priority)
with out.open("w") as file:
    for row in selected:
        print(json.dumps(row),file=file)
print(json.dumps({"retained_safe_new_route_locators":len(selected),
                  "prejoined_known_uncredited_id":sum(row["frame_native_id"] is not None for row in selected),
                  "sources":windows},indent=2))
