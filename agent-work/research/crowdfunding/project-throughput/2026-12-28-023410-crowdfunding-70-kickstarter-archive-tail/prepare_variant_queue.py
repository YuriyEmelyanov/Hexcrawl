"""Select original campaign description captures with exact untouched locator and native alias guards."""
from collections import Counter
import json
from pathlib import Path
import sys
from kickstarter_wayback import index_rows, project_url, route_index

folder, previous = map(Path, sys.argv[1:3])
known, excluded = route_index(folder / "route-stock.ndjson")
done = {r["native_id"] for r in map(json.loads, (previous/"kickstarter-wayback-decisions.ndjson").open())}
newly_closed = {project_url(r["canonical_url"]) for r in map(json.loads, (previous/"kickstarter-wayback-decisions.ndjson").open())}
excluded.update(newly_closed)
same_payload = set()
attempted = set()
for stage in ("next51", "next52"):
    for file in ("pilot-results.ndjson","strict-results.ndjson","retrieved-results.ndjson"):
        path=folder.parent/stage/file
        if not path.exists():
            continue
        for line in path.open():
            if not line.endswith("\n"):
                continue
            row=json.loads(line)
            attempted.add((row["capture"], row["original_url"]))
            if not row.get("error") and row.get("story") and row.get("cdx_digest"):
                same_payload.add((project_url(row["original_url"]), row["cdx_digest"]))

selected={}
rejected=Counter()
index_window={}
for path in sorted((folder/"cdx").glob("ks-description-cdx-*.json")):
    with path.open() as file:
        try:
            complete=bool(json.load(file))
        except json.JSONDecodeError:
            complete=False
    n=0
    for row in index_rows(path):
        n+=1
        route=project_url(row["original_url"])
        ids=known.get(route,set())
        if route in excluded or ids & done:
            rejected["reviewed_or_conflicting_route"]+=1
            continue
        if (row["capture"], row["original_url"]) in attempted:
            rejected["previously_attempted_capture"]+=1
            continue
        if (route,row["cdx_digest"]) in same_payload:
            rejected["same_creator_story_payload"]+=1
            continue
        native=next(iter(ids)) if len(ids)==1 else None
        row.update(frame_native_id=native)
        if route not in selected or row["capture"]<selected[route]["capture"]:
            selected[route]=row
    index_window[path.name]={"valid_index_lines":n, "complete_response":complete}

def priority(row):
    return (row["capture"] >= "20190101000000", row["frame_native_id"] is None, row["capture"], row["original_url"])

rows=sorted(selected.values(),key=priority)
with (folder/"archive-queue.ndjson").open("w") as file:
    for row in rows:
        print(json.dumps(row),file=file)
print(json.dumps({"archive_queue_size":len(rows),"joined_to_unreviewed_native_id":sum(r["frame_native_id"] is not None for r in rows),
                  "older_captures":sum(r["capture"]<"20190101000000" for r in rows),
                  "exact_suppression_counts":rejected,"capture_index":index_window},indent=2))
