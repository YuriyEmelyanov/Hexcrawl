"""Reconcile the archived and live verdicts, including explicit contradictory originals."""
import base64
import gzip
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from screen import norm, route

root = Path(__file__).parent
prior = root.parent / "batch73"

def json_at(path):
    return json.loads(path.read_text())

def lines_at(path):
    return [json.loads(line) for line in path.read_bytes().split(b"\n")[:-1]]

def write_json(name, data):
    (root / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")

def key(s):
    return " ".join(norm(s).split())

inventory = {row["native_id"]: row for row in json_at(root / "inventory.json")}
source_pool = {row["native_id"]: row for row in map(json.loads, gzip.open(root / "frontier-protected.ndjson.gz", "rt"))}
not_previously_queried = set(json_at(prior / "next-frontier.json")) - set(json_at(root / "previous-request-exclusions.json"))
credit = set(json_at(prior / "population-credit-raw.json")) | set(json_at(prior / "fresh-ids.json"))
assert set(inventory) == set(source_pool) == not_previously_queried
assert not set(inventory) & credit
assert len({route(r["canonical_url"]) for r in inventory.values()}) == len(inventory)

population = list(map(json.loads, gzip.open(prior / "population-rebuilt.ndjson.gz", "rt")))
assert len(population) == 58440
assert set(inventory) <= {r["native_id"] for r in population}
signature = defaultdict(set)
for r in population:
    if len(key(r["pitch"])) >= 28:
        signature[key(r["title"]), key(r["pitch"])].add(r["native_id"])
possible_alias = set().union(*(ids for ids in signature.values() if len(ids) > 1)) & set(inventory)
live = {r["native_id"]: r for r in lines_at(root / "decisions.ndjson")}
archived = {r["native_id"]: r for r in lines_at(root / "catalogue-accepted.ndjson")}
regional = {r["native_id"]: r for r in json_at(root / "regional-evidence.json")}
hold = dict(json_at(root / "fresh-hold-reasons.json"))
attempts = {r["native_id"]: r for r in lines_at(root / "captures-snapshot.ndjson")}
assert set(live) | set(hold) == attempts.keys()
assert not set(live) & set(hold)
assert set(attempts) | set(archived) <= inventory.keys()

def archive_veto(ident):
    return (
        ident in regional
        or hold.get(ident) in {"tabletop_game_or_mixed", "title_route_date_or_finish_conflict", "prior_launch_or_relaunch"}
    )

dropped = {ident: hold.get(ident) or "regional_original_pending" for ident in archived.keys() - live.keys() if archive_veto(ident)}
archived = {i: row for i, row in archived.items() if i not in dropped}
verdicts = archived | live
for ident in possible_alias & verdicts.keys():
    dropped[ident] = "same_title_and_creator_pitch_different_native_id"
    del verdicts[ident]
for ident, r in verdicts.items():
    if ident in attempts and attempts[ident].get("http_status") == 200:
        observed = attempts[ident]
        r["native_api_status"] = observed["status"]
        r["platform_outcome"] = "cancelled" if observed["is_cancelled"] else "funded" if observed["goal_raised"] else "below_goal" if observed["finished"] else "ongoing"
    if ident in regional:
        r["scope_external_sources"] = regional[ident]["sources"][2:]
    if ident == 215592:
        r["scope_external_sources"] = ["https://store.steampowered.com/app/4113450/Freedom__Glory/"]
    if ident == 236165:
        r["scope_external_sources"] = ["https://fr.linkedin.com/posts/wandrille-leroy-a3403a52_ici-sont-les-dragons-de-nouvelles-cartes-activity-7521609801945088000-uBwF"]
    assert r["platform"] == "Ulule" and r["native_id"] == ident and r["scope_evidence"] and r["verdict"]
assert not verdicts.keys() & credit

rows = sorted(verdicts.values(), key=lambda r: r["queue_position"])
for output in root.glob("decisions-[0-9]*.ndjson"):
    output.unlink()
for offset in range(0, len(rows), 48):
    (root / f"decisions-{offset:04d}.ndjson").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows[offset:offset+48]))

unattempted = inventory.keys() - attempts.keys() - verdicts.keys()
retained = {}
for ident in inventory.keys() - verdicts.keys():
    retained[ident] = dropped.get(ident) or hold.get(ident) or ("native_original_pending" if ident in unattempted else "further_author_source_required")
retry_order = [i for i in json_at(root / "api-priority.json") if i in unattempted]
prioritized = set(retry_order)
retry_order.extend(i for i in inventory if i in unattempted and i not in prioritized)
assert set(retry_order) == set(unattempted)
write_json("open-native-ids.json", retry_order)
write_json("open-status.json", sorted(retained.items()))
encoded_open = gzip.compress((root / "open-status.json").read_bytes(), mtime=0)
(root / "open-status.json.gz.b64").write_text(base64.b64encode(encoded_open).decode() + "\n")
write_json("credited-ids.json", sorted(verdicts))
write_json("archive-holds-vetoed.json", sorted(dropped.items()))
write_json("merge-audit.json", {
    "known_platform_population": len(population),
    "live_projection_sha256": hashlib.sha256(
        (root / "captures-snapshot.ndjson").read_bytes().rsplit(b"\n", 1)[0] + b"\n"
    ).hexdigest(),
    "archive_protected_frontier_sha256": hashlib.sha256(
        gzip.decompress((root / "frontier-protected.ndjson.gz").read_bytes())
    ).hexdigest(),
    "eligible_frontier": len(inventory),
    "previous_original_api_attempts_removed_from_initial_frontier": len(json_at(root / "previous-request-exclusions.json")),
    "exact_overlap_with_prior_credit": len(verdicts.keys() & credit),
    "source_scope_by_launch_year": dict(sorted(Counter(r["launch_utc"][:4] for r in inventory.values()).items())),
    "unresolved": len(retained),
    "originals_attempted": len(attempts),
    "originals_returned": sum(c.get("http_status") == 200 for c in attempts.values()),
    "originals_unattempted_and_unresolved": len(unattempted),
    "attempted_and_retained": len(set(retained) & attempts.keys()),
    "reviewed": len(rows),
    "source_by_mode": dict(Counter(r["decision_kind"] for r in rows)),
    "by_rule": dict(Counter(r["rule"] for r in rows)),
    "by_status": dict(Counter(r.get("platform_outcome", "not_needed_to_determine_scope") for r in rows)),
    "remaining_reasons": dict(Counter(retained.values())),
})
write_json("original-api-exceptions.json", [
    {"tool": "Ulule HTTP API", "native_id": ident, "observed_error": row["failure"],
     "source_url": row["source_url"], "http_status": row.get("http_status"), "cause_status": "unknown"}
    for ident, row in attempts.items() if row.get("failure")
])

# Ordered source receipts retain exact native identity without duplicating complete creator descriptions.
receipts = []
for r in attempts.values():
    receipts.append({k: r[k] for k in ("native_id", "source_url", "http_status", "body_sha256", "finished", "goal_raised", "is_cancelled", "failure", "retry_after") if k in r})
for old in root.glob("receipt-*.ndjson.gz.b64"):
    old.unlink()
for offset in range(0, len(receipts), 430):
    content = "".join(json.dumps(x, separators=(",", ":")) + "\n" for x in receipts[offset:offset+430]).encode()
    payload = gzip.compress(content, mtime=0)
    (root / f"receipt-{offset:04d}.ndjson.gz.b64").write_text(base64.b64encode(payload).decode() + "\n")
