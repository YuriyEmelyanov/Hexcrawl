"""Preserve original-source verdicts, subsequent captures and reproducible range selection."""
from collections import Counter
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import sys

folder, prior, prior_local = map(Path, sys.argv[1:4])

def read(name, root=folder):
    return json.loads((root / name).read_text())

def write(name, data):
    (folder / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")

def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()

def rows(path):
    with path.open() as stream:
        yield from map(json.loads, stream)

config = read("stage-config.json")
directory = config["directory"]
previous = json.loads(prior.read_text())
audit = read("bulk-screen-audit.json")
pieces = {}

def preserve(label, data, size):
    refs = []
    for offset in range(0, len(data), size):
        path = folder / f"{label}-{offset:05d}.ndjson.gz"
        text = "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in data[offset:offset+size])
        path.write_bytes(gzip.compress(text.encode(), mtime=0))
        refs.append(f"{directory}/{path.name}")
    result = {"rows": len(data), "refs": refs}
    pieces[label] = result
    return result

attempts = list(rows(folder / "warc-source-attempts.ndjson"))
completed_routes = {row["route"] for row in attempts}
queued = list(rows(folder / "upgraded-priority-cursor.ndjson"))
assert len({r["route"] for r in queued}) == len(queued)
assert completed_routes == {r["route"] for r in queued}, (len(completed_routes), len(queued))
remaining_previous = [
    row for row in rows(prior_local / "next-unopened-native-queue.ndjson")
    if row["route"] not in completed_routes
]
alt_raw_path = folder / "new-comparison-routes.ndjson"
alt_lookup = read("stock-route-crosswalk.json", folder / "compare-route-join")
excluded = Counter()
comparison = []
for record in rows(alt_raw_path):
    status = alt_lookup.get(record["route"], {})
    if status.get("status") in {"already_credited", "native_route_conflict"}:
        excluded[status["status"]] += 1
        continue
    comparison.append({**record, "frame_native_id": status.get("native_id")})
comparison.sort(key=lambda r: (not bool(r["frame_native_id"]), r["suffix"] != "description", r["route"]))

for label,size in (("warc-source-attempts",600),("regional-candidate-triage",350),("population-novel",450)):
    preserve(label,list(rows(folder / (label+".ndjson"))),size)
preserve("analyzed-priority-warc", queued, 1350)
preserve("next-priority-warc", remaining_previous, 1450)
preserve("comparison-priority-warc", comparison[:4500], 1500)
pop = pieces["population-novel"]["rows"]
if pop:
    ks = next(row for row in previous["platform_coverage"] if row["platform"] == "Kickstarter")
    write("population-update.json", {"adjustment": pop, "platforms": {"Kickstarter": {
        "previous_minimum": ks["minimum_known"], "new_minimum": ks["minimum_known"]+pop,
        "new_launch_identity_refs": pieces["population-novel"]["refs"],
        "comparison": "Exact original campaign IDs and launch dates, against the named population union. Years with unkeyed census additions and route conflicts remain outside additions."
    }}})
write("public-index-comparison.json", [
    json.loads(path.read_text()) for path in sorted((folder / "compare-index").glob("*-audit.json"))
])
stats = read("alternative-source-join.json")
stats.update(raw_alternative_cursor_sha256=digest(alt_raw_path),
             alternative_exact_route_exclusions=dict(excluded),
             alternative_stock_reconciliation=read("primary-stock-route-audit.json",folder/"compare-route-join"),
             alternative_filtered_queue=len(comparison),
             alternative_filtered_exact_native_ids=sum(bool(r.get("frame_native_id")) for r in comparison))
write("alternative-source-join.json",stats)
cursor = {
    "source_queue_positions_attempted":{"start":0,"end_exclusive":len(queued),
                                        "fetched_archived_records":len(attempts)},
    "queue_sha256":digest(folder / "upgraded-priority-cursor.ndjson"),
    "combined_original_index":read("public-warc-cursor.json",prior_local)["combined_original_index"],
    "remaining_unopened_distinct_routes":len(remaining_previous),
    "remaining_with_exact_joined_native_hint":sum(bool(r.get("frame_native_id")) for r in remaining_previous),
    "next_queue_count":pieces["next-priority-warc"]["rows"],
    "comparison_route_count":stats["new_archive_routes"],
    "comparison_after_stock_route_join":len(comparison),
    "comparison_with_exact_native_hint":stats["alternative_filtered_exact_native_ids"],
    "comparison_saved_queue_count":pieces["comparison-priority-warc"]["rows"],
    "transport_and_next_refs":pieces,
    "rules":"Index routes are source locators. Locators are never launch census or decisions by themselves.",
}
write("public-warc-cursor.json",cursor)
write("material-checks.json", {"next":cursor, "regional_candidate_provenance":f"{directory}/regional-review.json",
    "evidence_validation":{"original_kickstarter":audit["transport"],"ulule":read("original-ulule-production-audit.json")["eligible_native_ids"]}})
print(json.dumps(cursor,ensure_ascii=False),flush=True)
