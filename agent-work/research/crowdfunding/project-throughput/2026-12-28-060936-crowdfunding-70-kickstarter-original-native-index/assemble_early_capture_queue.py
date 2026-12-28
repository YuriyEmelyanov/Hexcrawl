"""Promote corroborated early archive paths into a native-deduplicated queue."""
from collections import Counter
import json
from pathlib import Path
import sys
from kickstarter_wayback import project_url

p=Path(sys.argv[1])
def rows(name):
    with (p/name).open() as stream:
        return list(map(json.loads,stream))

def write(name,items):
    with (p/name).open("w") as stream:
        for record in items:
            print(json.dumps(record,ensure_ascii=False),file=stream)

available=rows("next-capture-queue.ndjson")
witnesses={project_url(r["canonical_url"]):r for r in rows("next-route-stock.ndjson")}
assert len(available)==len(witnesses)
by_native={}
aliases=[]
def priority(r):
    return r["capture"],not r["original_url"].rstrip("/").endswith("/description"),r["original_url"]

for row in sorted(available,key=priority):
    native=row["frame_native_id"]
    assert native==witnesses[project_url(row["original_url"])]["native_id"]
    if native in by_native:
        aliases.append(row)
        continue
    by_native[native]=row
queue=list(by_native.values())
routes={project_url(r["original_url"]) for r in queue}
assert len(routes)==len(queue)
stock=[witnesses[project_url(r["original_url"])] for r in queue]
pending=rows("pending-native-join.ndjson")
assert routes.isdisjoint(project_url(r["original_url"]) for r in pending)
write("archive-queue.ndjson",queue)
write("route-stock.ndjson",stock)
write("unjoined-cdx-index.ndjson",[dict(r,frame_native_id=None) for r in pending])
write("verified-earlier-route-alternatives.ndjson",aliases)
write("next-capture-queue.ndjson",[])
write("next-route-stock.ndjson",[])
audit=json.loads((p/"enriched-queue-audit.json").read_text())
(p/"archive-queue-audit.json").write_text(json.dumps({
 "ready_new_routes":len(queue),"unmatched_public_capture_addresses":len(pending),
 "matching_native_routes_before_alias_guard":len(available),
 "alternate_routes_same_native_id":len(aliases),
 "captures_by_snapshot_year":dict(Counter(r["capture"][:4] for r in queue)),
 "previously_credited_removed":audit["held"].get("previously_credited",0),
 "original_source_probe":"early-cdx-audit.json","original_exact_index_join":"enriched-queue-audit.json",
 "catalogue_row_ref":"verified-earlier-route-alternatives.ndjson",
 "source_selection":"Older author-page snapshots with stock-backed identity. The previous 2020 stale-layout trial recovered only three descriptions from 298 read attempts, giving no verdicts.",
},ensure_ascii=False,indent=2)+"\n")
print(len(queue))
