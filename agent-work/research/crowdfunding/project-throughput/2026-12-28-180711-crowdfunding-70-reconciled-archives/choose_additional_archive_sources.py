"""Find new routes in independently downloaded public indexes for exact ID reconciliation."""
from collections import Counter
import gzip
from hashlib import file_digest
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit
from recover_bulk_captures import safe_route


def entries(path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt") as source:
        for line in source:
            if line.endswith("\n"):
                yield json.loads(line)


def signature(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


root, local = map(Path, sys.argv[1:3])
target = Path(os.environ["HEXC_ARCHIVE_JOIN_DIRECTORY"]) if "HEXC_ARCHIVE_JOIN_DIRECTORY" in os.environ else local / "compare-untouched"
target.mkdir(exist_ok=True)
cache = json.loads(gzip.open(local / "prior-replay-cache.json.gz", "rt").read())
already_decided = set()
for platform, locator in cache["routes"]:
    if platform != "Kickstarter" or not locator:
        continue
    parsed = safe_route(locator) if urlsplit(locator).netloc else locator
    if parsed:
        already_decided.add(parsed)
queued_paths = [local / name for name in ("overlap-cursor.ndjson", "unstarted-comparison-queue.ndjson")]
old_paths = sorted(root.glob("next*/original-warcs-*.ndjson"))
old_paths = [path for path in old_paths if path.parent != local]
known_routes = already_decided | {r["route"] for path in queued_paths + old_paths for r in entries(path)}
published_attempts = sorted(root.glob("next*/analyzed-priority-warc-*.ndjson.gz"))
known_routes.update(row["route"] for path in published_attempts for row in entries(path))
stock_routes = json.loads((local / "stock-route-crosswalk.json").read_text())

def order(row):
    return row["suffix"] == "description", row["suffix"] == "", row["timestamp"]

best = {}
audits = []
rejects = Counter()
index_dirs = [Path(arg) for arg in sys.argv[3:]] or [local / "fresh-cdx"]
for path in sorted(path for directory in index_dirs for path in directory.glob("*-captures.ndjson")):
    audit = path.with_name(path.name.replace("-captures.ndjson", "-audit.json"))
    if not audit.exists():
        continue
    index_run = json.loads(audit.read_text())
    # A range parser writes the audit only after the capture stream closes.
    if path.stat().st_mtime_ns > audit.stat().st_mtime_ns or not index_run.get("unique_captures"):
        continue
    items = 0
    for row in entries(path):
        items += 1
        route = row["route"]
        if row["mime"] == "warc/revisit":
            rejects["revisit_without_original_payload"] += 1
            continue
        if route in known_routes:
            rejects["previously_decided_saved_or_attempted_route"] += 1
            continue
        match = stock_routes.get(route, {})
        if match.get("status") in {"already_credited", "native_route_conflict"}:
            rejects[match["status"]] += 1
            continue
        if route not in best or order(row) > order(best[route]):
            best[route] = {**row, "frame_native_id": match.get("native_id")}
    audits.append({"collection_capture_file":str(path), "sha256":signature(path), "rows":items})
with (target / "overlap-cursor.ndjson").open("w") as stream:
    for route in sorted(best):
        print(json.dumps(best[route], ensure_ascii=False), file=stream)
audit = {
    "known_or_queued_routes": len(known_routes), "new_routes_before_native_reconciliation": len(best),
    "skipped": dict(rejects), "indexes": audits,
    "creator_archive_attempts_considered": [{"file": str(path), "sha256": signature(path)} for path in old_paths],
    "preceding_attempted_cursors": [{"file": str(path), "sha256": signature(path)} for path in published_attempts],
}
(target / "fresh-routing-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
print({key: value for key, value in audit.items() if not isinstance(value, list)}, flush=True)
