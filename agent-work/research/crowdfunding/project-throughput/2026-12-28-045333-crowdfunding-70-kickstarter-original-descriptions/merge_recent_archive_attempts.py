"""Promote just the completed source attempts from the supplementary queue."""
from collections import Counter
import json
from pathlib import Path
import sys

from kickstarter_wayback import project_url

root = Path(sys.argv[1])
source = root / "recent-results.ndjson"
if not source.exists() or (root / "recent-attempt-audit.json").exists():
    sys.exit(0)

def rows(name):
    with (root / name).open() as file:
        return [json.loads(line) for line in file if line.endswith("\n")]

def write(name, records):
    with (root / name).open("w") as file:
        for record in records:
            print(json.dumps(record, ensure_ascii=False), file=file)

def capture_key(row):
    return row["original_url"], row["capture"]

recent = rows(source.name)
if not recent:
    sys.exit(0)
recent_keys = {capture_key(row) for row in recent}
planned = rows("next-capture-queue.ndjson")
promoted = [row for row in planned if capture_key(row) in recent_keys]
assert len(recent) == len(recent_keys) == len(promoted)
base_queue = rows("archive-queue.ndjson")
base_routes = {project_url(row["original_url"]) for row in base_queue}
new_routes = {project_url(row["original_url"]) for row in promoted}
assert len(new_routes) == len(promoted) and base_routes.isdisjoint(new_routes)
base_ids = {row["frame_native_id"] for row in base_queue}
assert base_ids.isdisjoint(row["frame_native_id"] for row in promoted)
base_stock = rows("route-stock.ndjson")
recent_stock = rows("next-route-stock.ndjson")
promoted_stock = [row for row in recent_stock if project_url(row["canonical_url"]) in new_routes]
assert len(promoted_stock) == len(promoted)

raw_recent = rows("unjoined-cdx-index.ndjson")
assert recent_keys <= {capture_key(row) for row in raw_recent}
pending_native = rows("pending-native-join.ndjson")
assert recent_keys.isdisjoint(capture_key(row) for row in pending_native)
primary = rows("retrieved-results.ndjson")
assert recent_keys.isdisjoint(capture_key(row) for row in primary)
write("archive-queue.ndjson", base_queue + promoted)
write("route-stock.ndjson", base_stock + promoted_stock)
write("retrieved-results.ndjson", primary + recent)
write("unjoined-cdx-index.ndjson", [row for row in raw_recent if capture_key(row) not in recent_keys])
write("next-capture-queue.ndjson", [row for row in planned if capture_key(row) not in recent_keys])
write("next-route-stock.ndjson", [row for row in recent_stock if project_url(row["canonical_url"]) not in new_routes])

outcomes = Counter(row.get("error", "native_page") for row in recent)
audit = {
    "prepared_locations":len(planned),"attempted":len(recent),"untouched":len(planned)-len(recent),
    "native_with_original_story":sum(bool(row.get("native_id") and row.get("story")) for row in recent),
    "transport_outcomes":dict(outcomes),
    "source_queue_audit":"enriched-queue-audit.json",
    "classification":"Completed reads share the original native replay and scope guard. A snapshot attempt is not a verdict.",
}
(root / "recent-attempt-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2)+"\n")
p = root / "archive-queue-audit.json"
queue_audit=json.loads(p.read_text())
queue_audit["main_route_count_before_supplement"] = len(base_queue)
queue_audit["ready_new_routes"] = len(base_queue) + len(promoted)
queue_audit["recent_attempt_ref"] = "recent-attempt-audit.json"
p.write_text(json.dumps(queue_audit, ensure_ascii=False, indent=2)+"\n")
print(json.dumps(audit, ensure_ascii=False))
