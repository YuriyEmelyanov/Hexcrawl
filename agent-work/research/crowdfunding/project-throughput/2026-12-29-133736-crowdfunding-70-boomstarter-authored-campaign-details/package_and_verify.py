"""Pack exact archive receipts and verify the continuation against published native IDs."""
import base64
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).parent
before = Path("batch121")
archive_streams = ("originals.ndjson", "success-originals.ndjson")

def records(path):
    if path.exists():
        with path.open() as source:
            yield from map(json.loads, source)

def ids(path):
    return set(json.loads(path.read_text()))

def archive_key(row):
    return (row.get("expected_native_id"), row["capture_timestamp"], row["url"])

def receipt_key(row):
    return tuple(row.get(k) for k in ("warc_target", "body_sha256", "capture_timestamp", "filename", "offset", "length"))

def pack(stem, rows, size):
    for p in root.glob(stem + "-*.ndjson.gz.b64"):
        p.unlink()
    files = {}
    for start in range(0, len(rows), size):
        payload = "".join(json.dumps(r, ensure_ascii=False, separators=(",", ":"))+"\n" for r in rows[start:start+size]).encode()
        compressed = gzip.compress(payload, mtime=0)
        name = f"{stem}-{start:04d}.ndjson.gz.b64"
        path = root / name
        path.write_bytes(base64.b64encode(compressed)+b"\n")
        assert payload == gzip.decompress(base64.b64decode(path.read_bytes()))
        files[name] = {"rows": min(size, len(rows)-start), "ndjson_sha256": sha256(payload).hexdigest(),
                       "compressed_sha256": sha256(compressed).hexdigest()}
    return files

prior = set()
for stage,name in [(77,"credit-ids.json"), *((n,"credited-ids.json") for n in (77,79,80,81,82,83,88,93,99,102,108,110,111,113,115,116,117,121))]:
    previous = ids(Path(f"batch{stage}",name))
    assert not prior & previous
    prior |= previous
assert len(prior) == 8885
prior_open = ids(before / "next-native-ids.json")
prior_new = {r["native_id"] for b in (110,111,113,115,116,117,121) for r in records(Path(f"batch{b}/new-population.ndjson"))}
assert len(prior_open) == 1038 and len(prior_new) == 35
assert not prior & prior_open
failures = set(prior_new)
for path in Path("batch77/source").glob("*disjoint-below-goal-launches-*.ndjson.gz"):
    with gzip.open(path, "rt") as source:
        failures.update(row["native_id"] for row in map(json.loads, source))
assert len(failures) == 7251

population = list(records(root / "new-population.ndjson"))
known_additions = {r["native_id"] for r in population}
success = {r["native_id"] for r in records(root / "successful-native-join.ndjson")}
prior_success = {r["native_id"] for b in (110,111,113,115,116,117,121) for r in records(Path(f"batch{b}/successful-native-join.ndjson"))}
assert not known_additions & (failures | prior | prior_open | success)
assert not success & (failures | prior | prior_open)
assert len((prior - failures) | prior_success | success) <= 2752

decisions = [r for p in sorted(root.glob("decisions-*.ndjson")) for r in records(p)]
seen = {r["native_id"] for r in decisions}
alias = set()
for line in (root / "alias-blocks.tsv").read_text().splitlines():
    fields = line.split("\t")
    alias.update([int(fields[0]), int(fields[2])])
assert len(seen) == len(decisions)
assert not seen & (prior | alias) and not known_additions & alias
assert seen == ids(root / "credited-ids.json")
assert all(d["platform"] == "Boomstarter" for d in decisions)
next_ids = ids(root / "next-native-ids.json")
assert next_ids == (prior_open | success | known_additions) - seen
direct = [r for name in archive_streams for r in records(root / name)]
requested = {archive_key(r) for r in direct}
reported = {receipt_key(r): r for r in direct if r["transport"] == "response"}
for r in records(root / "successful-proof-captures.ndjson"):
    reported[receipt_key(r)] = r
wanted = {receipt_key(d["source"]) for d in decisions}
for b in (110,111,113,115,116,117,121):
    for name in archive_streams:
        for r in records(Path(f"batch{b}/{name}")):
            key=receipt_key(r)
            if r.get("transport")=="response" and key in wanted:
                reported[key]=r
available = reported.keys()
assert all(receipt_key(d["source"]) in available for d in decisions)
assert all(receipt_key(r) in available for r in population)

# Keep the stable original body digest and public WARC byte range, plus a small
# native proof excerpt sufficient for auditing identity and launch membership.
keep = ("url", "status", "mime", "filename", "offset", "length", "collection",
        "capture_timestamp", "index_row", "index_receipt", "route", "expected_native_id",
        "body_sha256", "warc_target", "transport", "error", "http_status", "native_id",
        "title", "pitch", "outcome_evidence", "canonical_url", "mode", "goal_rub",
        "pledged_rub", "supporters", "timer_text", "public_state", "closing_text", "proof_of_success")
unavailable = [r for r in direct if r["transport"] != "response"]
receipts = [{k: r[k] for k in keep if k in r} for r in [*reported.values(), *unavailable]]
files = pack("archive-receipts", receipts, 115)
all_positions = [r for sub in ("success-index", "original-index") for r in records(root / sub / "positions.ndjson")]
remainder = [r for r in all_positions if archive_key(r) not in requested and r["expected_native_id"] not in seen]
files.update(pack("unrequested-archive-positions", remainder, 200))
previous = json.loads((before / "archive-audit.json").read_text())
global_before = 546503
after = global_before + len(seen)
known = previous["known_launches"] + len(known_additions)
required = (7*known+9)//10
a = {
    "previous_checkpoint": "agent-work/research/crowdfunding/project-throughput/2026-12-29-133305-crowdfunding-70-ulule-remaining-primary-material/summary.json",
    "previous_boomstarter_credits": len(prior), "delta_unique_reviewed": len(seen),
    "delta_unique_known": len(known_additions), "alias_ids_on_hold": len(alias),
    "original_warc_positions": len(all_positions), "original_warc_requests": len(direct),
    "unrequested_original_warc_positions": len(remainder), "archived_successes_inside_dated_baseline": len(success),
    "transport_failures": dict(Counter(r.get("error",r["transport"]) for r in direct if r["transport"] != "response")),
    "previous_global_reviewed": global_before, "global_reviewed": after, "known_launches": known,
    "target_required": required, "target_remaining": max(0, required-after), "target_reached": 10*after >= 7*known,
    "evidence_packs": files
}
(root / "archive-audit.json").write_text(json.dumps(a, ensure_ascii=False, indent=2)+"\n")
print({k:v for k,v in a.items() if k != "evidence_packs"})
