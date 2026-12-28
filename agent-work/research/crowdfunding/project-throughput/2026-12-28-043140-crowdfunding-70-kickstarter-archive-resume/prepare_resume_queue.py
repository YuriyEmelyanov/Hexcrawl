"""Reproduce the exact unopened native archive tranche from the prior cursor."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlsplit


def route(url):
    return urlsplit(url).path.rstrip("/").removesuffix("/description")


def write_ndjson(path, rows):
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows))


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("previous", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
source = args.previous
target = args.destination
checkpoint = json.loads((target / "stage-config.json").read_text())["previous"]
queue_file = source / "untouched-captures.ndjson"
queue = list(map(json.loads, queue_file.open()))
identity_by_route = {route(row["original_url"]): row["frame_native_id"] for row in queue}
assert len(queue) == len(identity_by_route) == len(set(identity_by_route.values()))
stock = [
    row for row in map(json.loads, (source / "route-stock.ndjson").open())
    if route(row["canonical_url"]) in identity_by_route
]
assert {route(row["canonical_url"]): row["native_id"] for row in stock} == identity_by_route
assert not any(row["previously_credited"] for row in stock)
(target / "archive-queue.ndjson").write_bytes(queue_file.read_bytes())
write_ndjson(target / "route-stock.ndjson", stock)
audit = {
    "previous_checkpoint": checkpoint,
    "queue_source": checkpoint.replace("summary.json", "archive-cursor.json"),
    "ready_new_routes": len(queue),
    "canonical_route_and_native_id_matches": len(stock),
    "exact_source_sha256": sha256(queue_file.read_bytes()).hexdigest(),
    "native_parser": "Legacy js-full-description and current full-description",
    "ordering": "Unchanged from the published untouched cursor",
    "previous_legacy_description_cursor": checkpoint.replace("summary.json", "legacy-description-backlog.json"),
}
(target / "archive-queue-audit.json").write_text(json.dumps(audit, indent=2) + "\n")
