"""Reopen only archived pages with matched native IDs and missing parsed descriptions."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlsplit


def route(url):
    return urlsplit(url).path.rstrip("/").removesuffix("/description")


def save(path, rows):
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows))


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("backlog", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
source = args.backlog
target = args.destination
manifest = json.loads((source / "legacy-description-backlog.json").read_text())
raw = (source / "legacy-description-backlog.ndjson").read_bytes()
assert sha256(raw).hexdigest() == manifest["candidate_ledger_sha256"]
rows = list(map(json.loads, raw.splitlines()))
assert len({r["native_id"] for r in rows}) == len(rows) == manifest["ready_previously_blank_uncredited_native"]
assert len({route(r["canonical_url"]) for r in rows}) == len(rows)
originals = {}
for path in sorted({Path(row["source_frame"]) for row in rows}):
    needed = {r["native_id"]: r for r in rows if r["source_frame"] == str(path)}
    for row in map(json.loads, path.open()):
        expected = needed.get(row.get("native_id"))
        if expected and row["source_sha256"] == expected["source_sha256"] and row["archive_url"] == expected["archive_url"]:
            assert not row["story"], row["native_id"]
            originals[row["native_id"]] = row
assert len(originals) == len(rows)
queue, native_stock = [], []
for row in rows:
    initial = originals[row["native_id"]]
    native = row["native_id"]
    launch = row["launch_utc"]
    url = row["canonical_url"]
    queue.append({"capture": row["capture"], "original_url": row["original_url"],
                  "frame_native_id": native, "index_file": "legacy-description-backlog",
                  "expected_capture_sha256": row["source_sha256"]})
    witness = initial.get("identity_inventory_witness") or {
        "title": row["title"], "launch_utc": launch, "canonical_url": url,
        "source_category": initial.get("source_category") or "",
        "inventory_source": row["archive_url"],
    }
    native_stock.append({"native_id": native, "canonical_url": url,
                         "inventory_witnesses": [witness], "previously_credited": False})
assert {route(q["original_url"]): q["frame_native_id"] for q in queue} == {
    route(i["canonical_url"]): i["native_id"] for i in native_stock
}
save(target / "legacy-archive-queue.ndjson", queue)
save(target / "legacy-route-stock.ndjson", native_stock)
(target / "legacy-preflight-audit.json").write_text(json.dumps({
    "candidate_ledger_sha256": manifest["candidate_ledger_sha256"],
    "source_row_refs": manifest["source_row_refs"],
    "original_identity_digest_and_blank_description": len(queue),
    "next_run_must_deduplicate_against_fresh_saved_decisions": True
}, indent=2) + "\n")
