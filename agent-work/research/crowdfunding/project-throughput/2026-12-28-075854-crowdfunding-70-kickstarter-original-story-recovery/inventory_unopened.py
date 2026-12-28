"""Preserve valid complete public index responses and remove previously queued paths."""
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import sys
from kickstarter_wayback import index_rows, project_url

work, output = map(Path, sys.argv[1:3])
prior = {project_url(row["original_url"])
         for filename in sys.argv[3:]
         for row in map(json.loads, Path(filename).open())}
sources, routes = {}, {}
receipts = work / "partitioned-transport.ndjson"
for attempt in map(json.loads, receipts.open()):
    path = work / attempt["file"]
    if attempt["curl_exit"] != 0 or not attempt["transport"].startswith("200 "):
        continue
    body = path.read_bytes()
    if sha256(body).hexdigest() != attempt["downloaded_body_sha256"]:
        raise ValueError(f"Index response changed: {path.name}")
    try:
        index = json.loads(body)
    except json.JSONDecodeError:
        continue
    count, new = 0, 0
    for row in index_rows(path):
        path_key = project_url(row["original_url"])
        if not path_key:
            continue
        count += 1
        if path_key in prior:
            continue
        new += 1
        existing = routes.get(path_key)
        if (existing is None or
            (row["original_url"].rstrip("/").endswith("/description"), row["capture"]) >
            (existing["original_url"].rstrip("/").endswith("/description"), existing["capture"])):
            routes[path_key] = {**row, "frame_native_id": None}
    sources[attempt["prefix"]] = {
        "valid_rows": count, "fresh_rows_before_cross_prefix_dedup": new,
        "public_query": attempt["public_query"], "sha256": sha256(body).hexdigest(),
        "reply_row_limit_reached": len(index)==5001,
    }
with (output / "unjoined-cdx-index.ndjson").open("w") as out:
    for row in sorted(routes.values(), key=lambda row: (row["capture"], row["original_url"])):
        print(json.dumps(row), file=out)
audit={"sources":sources,"deduped_names_already_queued":len(prior),"fresh_canonical_routes":len(routes),
       "evidence_boundary":"Only fully parsed index responses. A capped request is an inventory slice."}
(output / "new-prefix-index-audit.json").write_text(json.dumps(audit,indent=2) + "\n")
print({k:v for k,v in audit.items() if k != "sources"})
