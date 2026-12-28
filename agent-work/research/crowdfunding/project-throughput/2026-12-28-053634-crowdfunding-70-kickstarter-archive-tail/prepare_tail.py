"""Rebuild the next archive tranche from the saved cursor and retain late source reads."""
import json
from hashlib import sha256
from pathlib import Path
import sys
from urllib.parse import urlsplit

saved, original, out = map(Path, sys.argv[1:4])

def read(path):
    with path.open() as stream:
        return [json.loads(line) for line in stream if line.endswith("\n")]

def write(file, rows):
    with (out / file).open("w") as stream:
        for record in rows:
            print(json.dumps(record, ensure_ascii=False), file=stream)

def key(row):
    return row["original_url"], row["capture"]

def route(url):
    return urlsplit(url).path.rstrip("/").removesuffix("/description")

primary = saved / "untouched-captures.ndjson"
secondary = saved / "next-capture-queue.ndjson"
queue = read(primary) + read(secondary)
ids = {r["frame_native_id"] for r in queue}
routes = {route(r["original_url"]) for r in queue}
assert len(ids) == len(queue) == len(routes)
stock = [r for f in ("route-stock.ndjson", "next-route-stock.ndjson")
         for r in read(saved / f) if route(r["canonical_url"]) in routes]
assert len(stock) == len(queue)
assert {route(r["canonical_url"]): r["native_id"] for r in stock} == {
    route(r["original_url"]): r["frame_native_id"] for r in queue
}
prior_queue = {key(row): row for row in queue}
late = []
for name in ("retrieved-results.ndjson", "recent-results.ndjson"):
    for row in read(original / name):
        if key(row) not in prior_queue:
            continue
        if row.get("error"):
            continue
        shot = prior_queue[key(row)]
        assert row["frame_native_id"] == shot["frame_native_id"] == row["native_id"]
        if shot.get("expected_capture_sha256"):
            assert row["source_sha256"] == shot["expected_capture_sha256"]
        late.append(row)
assert len({key(row) for row in late}) == len(late)
write("archive-queue.ndjson", queue)
write("route-stock.ndjson", stock)
write("retrieved-results.ndjson", late)
(out / "archive-queue-audit.json").write_text(json.dumps({
    "ready_new_routes":len(queue),
    "original_cursor":"../2026-12-28-045333-crowdfunding-70-kickstarter-original-descriptions/archive-cursor.json",
    "main_tail":len(read(primary)), "additional_2021_to_2023_tail":len(read(secondary)),
    "route_and_native_join_matches":len(stock),
    "transported_near_prior_cutoff_without_saved_verdict":len(late),
    "primary_queue_sha256":sha256(primary.read_bytes()).hexdigest(),
    "secondary_queue_sha256":sha256(secondary.read_bytes()).hexdigest(),
    "credited_from_address_or_download_only":0,
}, indent=2)+"\n")
