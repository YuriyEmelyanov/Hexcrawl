"""Combine the two verified independent native archive queues without repeated launches."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit


def route(url):
    return urlsplit(url).path.rstrip("/").removesuffix("/description")


def read(path):
    with path.open() as file:
        yield from map(json.loads, file)


def write(path, rows):
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows))


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("previous", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
previous, out = args.previous, args.destination
checkpoint = json.loads((out / "stage-config.json").read_text())["previous"]
new = list(read(previous / "untouched-captures.ndjson"))
legacy = list(read(out / "legacy-archive-queue.ndjson"))
fresh_native = {r["frame_native_id"] for r in new}
legacy_native = {r["frame_native_id"] for r in legacy}
assert len(new) == len(fresh_native) and len(legacy) == len(legacy_native)
assert fresh_native.isdisjoint(legacy_native)
assert {route(r["original_url"]) for r in new}.isdisjoint(route(r["original_url"]) for r in legacy)
already_closed = {
    r["native_id"]
    for path in previous.glob("kickstarter-*-decisions.ndjson")
    for r in read(path)
}
fresh_nonempty_layout = [r for r in new if r["capture"] < "20200101"]
legacy_nonempty_layout = [r for r in legacy if "20150101" <= r["capture"] < "20200101"]
lower_priority = (
    [r for r in new if r["capture"] >= "20200101"] +
    [r for r in legacy if r["capture"] < "20150101" or r["capture"] >= "20200101"]
)
ordered = [row for row in fresh_nonempty_layout + legacy_nonempty_layout + lower_priority
           if row["frame_native_id"] not in already_closed]
stock = {route(r["canonical_url"]): r
         for path in (previous / "route-stock.ndjson", out / "legacy-route-stock.ndjson")
         for r in read(path)}
used_stock = [stock[route(r["original_url"])] for r in ordered]
assert {route(r["original_url"]): r["frame_native_id"] for r in ordered} == {
    route(i["canonical_url"]): i["native_id"] for i in used_stock
}
write(out / "archive-queue.ndjson", ordered)
write(out / "route-stock.ndjson", used_stock)
stage_stats = json.loads((previous / "archive-layout-yield.json").read_text())
audit = {
    "previous_checkpoint": checkpoint,
    "queue_source": checkpoint.replace("summary.json", "archive-cursor.json"),
    "ready_new_routes": len(ordered),
    "fresh_from_published_untouched_cursor": len(new),
    "exact_original_digest_recovery": len(legacy),
    "removed_closed_native_ids": len(new) + len(legacy) - len(ordered),
    "archive_dates_by_expected_story_availability": {
        "unopened_through_2019": len(fresh_nonempty_layout),
        "previously_blank_2015_to_2019": len(legacy_nonempty_layout),
        "other_untouched_and_legacy": len(lower_priority),
    },
    "measured_prior_stage_capture_yield": stage_stats,
    "legacy_source": json.loads((out / "legacy-preflight-audit.json").read_text()),
    "ordering": "New first-party captures through 2019 first, then recoverable old descriptions with exact original SHA-256, then other dated captures. All original and legacy tails stay in the published cursor."
}
(out / "archive-queue-audit.json").write_text(json.dumps(audit, indent=2) + "\n")
