"""Measure unreviewed 2021–2023 launches with a public Kickstarter description capture."""
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

from kickstarter_wayback import index_rows, project_url
from reconcile import replay

repo, root, previous, inventory = map(Path, sys.argv[1:5])
probe = root / "source-probes/newer-archive"
transport = [json.loads(line) for line in (probe / "partitioned-transport.ndjson").open()]
closed = set(json.load(gzip.open(root / "legacy-credited-native.json.gz", "rt")))
closed.update(native for platform, native in replay(repo, previous)[1] if platform == "Kickstarter")
current_routes = set()
current_ids = set()
for row in map(json.loads, (root / "archive-queue.ndjson").open()):
    current_routes.add(project_url(row["original_url"]))
    current_ids.add(row["frame_native_id"])

latest_capture = {}
counts = Counter()
for request in transport:
    data = probe / request["file"]
    if not data.exists():
        continue
    assert sha256(data.read_bytes()).hexdigest() == request["downloaded_body_sha256"]
    for row in index_rows(data):
        route = project_url(row["original_url"])
        counts["complete_native_description_locators"] += 1
        if route in current_routes:
            counts["in_current_queue"] += 1
            continue
        if route not in latest_capture or row["capture"] > latest_capture[route]["capture"]:
            latest_capture[route] = row

witnesses = defaultdict(dict)
for index, line in enumerate(inventory.open(), 1):
    row = json.loads(line)
    url = row.get("canonical_url")
    if row["platform"] != "Kickstarter" or not url:
        continue
    route = project_url(url)
    if route not in latest_capture:
        continue
    parsed = urlsplit(url)
    canonical = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, "", ""))
    date = row.get("launch_utc")
    source=row.get("source_capture") or row.get("archive_member")
    line_number=row.get("source_line") or row.get("source_csv_line")
    if not row.get("title") or not date or not source or not line_number:
        continue
    witnesses[route][(row["native_id"], date[:10])] = {
        "title":row["title"], "launch_utc":date, "canonical_url":canonical,
        "source_category":row.get("category"), "inventory_source":source,
        "source_line":line_number, "source_row_in_line":row.get("source_row_in_line"),
        "stock_row_number":index,
    }

matched, route_stock, pending = [], [], []
ready_ids = set()
for route, capture in sorted(latest_capture.items(), key=lambda item: (item[1]["capture"],item[0]), reverse=True):
    known = witnesses.get(route, {})
    if not known:
        counts["unjoined"] += 1
        pending.append(dict(capture, reason="no_matching_canonical_url_in_this_metadata_join"))
        continue
    if len(known) != 1:
        counts["native_identity_or_launch_day_conflict"] += 1
        pending.append(dict(capture, reason="known_route_has_conflicting_launch_identity"))
        continue
    (native, day), witness = next(iter(known.items()))
    if native in closed:
        counts["previously_credited"] += 1
        continue
    if native in current_ids or native in ready_ids:
        counts["native_id_in_prior_queue_or_verified_alias"] += 1
        continue
    if not "2021-01-01" <= day < "2024-01-01":
        counts["launch_date_not_in_pilot_span"] += 1
        continue
    ready_ids.add(native)
    matched.append(dict(capture, frame_native_id=native))
    route_stock.append({"native_id":native,"canonical_url":witness["canonical_url"],
                        "inventory_witnesses":[witness],"previously_credited":False})

def write_lines(path, rows):
    with path.open("w") as file:
        for row in rows:
            print(json.dumps(row, ensure_ascii=False), file=file)

write_lines(root / "next-capture-queue.ndjson", matched)
write_lines(root / "next-route-stock.ndjson", route_stock)
write_lines(root / "unjoined-cdx-index.ndjson", [dict(row, frame_native_id=None) for row in latest_capture.values()])
write_lines(root / "pending-native-join.ndjson", pending)
audit = {
    "purpose":"Test a different archive tranche for 2021–2023 launches with a single native ID and launch day.",
    "source_requests":transport,"prepared_original_inventory": inventory.name,
    "stocked_inventory_evidence":"agent-work/research/crowdfunding/project-throughput/2026-12-27-200320-crowdfunding-70-kickstarter-language-offers/inputs.json",
    "raw_unjoined_routes":len(latest_capture),"ready_unopened_routes":len(matched),
    "pending_unopened_routes":len(pending),"held":counts,"capture_retrieval_yield":None,
    "rule":"Complete catalogue rows establish locators only. Planned snapshots do not change coverage or the known population.",
}
(root / "enriched-queue-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
print(json.dumps({"ready":len(matched),"pending":len(pending),"counts":counts}))
