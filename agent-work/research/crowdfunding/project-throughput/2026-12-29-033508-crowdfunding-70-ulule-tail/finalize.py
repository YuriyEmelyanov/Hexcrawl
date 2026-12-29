"""Freeze this original-API queue, protect prior credit, and write portable receipts."""
import base64
import gzip
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from screen import norm, route

root = Path(__file__).parent
repo = root.parent
def load(path):
    return json.loads(path.read_text())

def lines(path):
    return [json.loads(row) for row in path.read_bytes().split(b"\n")[:-1]]

def write_json(name, data):
    (root / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")

def compress(name, data):
    (root / name).write_text(base64.b64encode(gzip.compress(data, mtime=0)).decode() + "\n")

queue = load(root / "open-native-ids.json")
inventory = {r["native_id"]: r for r in load(root / "inventory.json")}
assert len(queue) == len(set(queue)) == len(inventory) and set(queue) == inventory.keys()
source_files = [
    repo / "batch73/population-credit-raw.json",
    repo / "batch73/fresh-ids.json",
    repo / "batch74/credited-ids.json",
]
if (root / "previous-stage-credits.json").exists():
    source_files.append(root / "previous-stage-credits.json")
credit = set().union(*(load(r) for r in source_files))
assert inventory.keys().isdisjoint(credit)
assert len({route(r["canonical_url"]) for r in inventory.values()}) == len(inventory)

population_source = repo / "batch73/population-rebuilt.ndjson.gz"
population = list(map(json.loads, gzip.open(population_source, "rt")))
assert len(population) == 58440 and inventory.keys() <= {r["native_id"] for r in population}
signature = defaultdict(set)
routes = defaultdict(set)
for row in population:
    native_id = row["native_id"]
    routes[route(row["canonical_url"])].add(native_id)
    if len(norm(row["pitch"])) >= 28:
        signature[norm(row["title"]), norm(row["pitch"])].add(native_id)
aliases = set().union(*(ids for ids in (*signature.values(), *routes.values()) if len(ids) > 1))

attempts = {r["native_id"]: r for r in lines(root / "captures-snapshot.ndjson")}
assert attempts.keys() <= inventory.keys()
verdicts = {r["native_id"]: r for r in lines(root / "decisions.ndjson")}
holds = dict(load(root / "fresh-hold-reasons.json"))
assert verdicts.keys().isdisjoint(holds)
assert verdicts.keys() | holds.keys() == attempts.keys()
regional = {r["native_id"]: r for r in load(root / "regional-evidence.json")}
for ident in aliases & verdicts.keys():
    del verdicts[ident]
    holds[ident] = "shared_archive_route_or_title_pitch_alias"
for ident, verdict in verdicts.items():
    original = attempts[ident]
    verdict["native_api_status"] = original["status"]
    verdict["platform_outcome"] = "cancelled" if original["is_cancelled"] else "funded" if original["goal_raised"] else "below_goal" if original["finished"] else "ongoing"
    if ident in regional:
        verdict["scope_external_sources"] = regional[ident]["sources"][2:]
    assert verdict["source_url"] and verdict["source_sha256"] and verdict["scope_evidence"]
    assert "2010-01-01" <= verdict["launch_utc"][:10] < "2026-12-04"
unattempted = [i for i in queue if i not in attempts]
holds.update((i, "original_not_requested") for i in unattempted)
assert verdicts.keys().isdisjoint(holds) and verdicts.keys() | holds.keys() == inventory.keys()
assert verdicts.keys().isdisjoint(credit)

for previous in (*root.glob("decisions-[0-9]*.ndjson"), *root.glob("receipt-*.ndjson.gz.b64")):
    previous.unlink()
rows = [verdicts[i] for i in queue if i in verdicts]
for start in range(0, len(rows), 48):
    (root / f"decisions-{start:04d}.ndjson").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows[start:start+48]))
receipts = [{k: r[k] for k in ("native_id", "source_url", "http_status", "body_sha256", "finished",
                              "goal_raised", "is_cancelled", "failure", "retry_after") if k in r}
            for r in attempts.values()]
for start in range(0, len(receipts), 430):
    content = "".join(json.dumps(r, separators=(",", ":")) + "\n" for r in receipts[start:start+430]).encode()
    compress(f"receipt-{start:04d}.ndjson.gz.b64", content)
compress("open-status.json.gz.b64", json.dumps(sorted(holds.items()), separators=(",", ":")).encode())
write_json("next-native-ids.json", unattempted)
write_json("credited-ids.json", sorted(verdicts))
write_json("original-api-exceptions.json", [r for r in receipts if r.get("failure")])
write_json("merge-audit.json", {
    "known_platform_population": len(population),
    "source_scope_by_launch_year": dict(sorted(Counter(r["launch_utc"][:4] for r in inventory.values()).items())),
    "eligible_frontier": len(queue),
    "prior_credit_guard_sizes": {f.name: len(load(f)) for f in source_files},
    "exact_overlap_with_prior_credit": len(verdicts.keys() & credit),
    "originals_attempted": len(attempts),
    "originals_returned": sum(r.get("http_status") == 200 and not r.get("failure") for r in receipts),
    "originals_unattempted_and_unresolved": len(unattempted),
    "attempted_and_retained": len(set(holds) & attempts.keys()),
    "reviewed": len(rows),
    "unresolved": len(holds),
    "by_rule": dict(Counter(r["rule"] for r in rows)),
    "by_status": dict(Counter(r["platform_outcome"] for r in rows)),
    "remaining_reasons": dict(Counter(holds.values())),
    "sha256": {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in (*source_files, population_source)},
})
