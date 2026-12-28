"""Reopen archived holds only when the original capture has independently corroborated scope."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import random
import sys

from creator_scoped_formats import capture_verdict
from kickstarter_wayback import project_url

work = Path(sys.argv[1])
sources = [Path(p) for p in sys.argv[2:]]
records = defaultdict(dict)
inputs = {}
for path in sources:
    prior_hold_ref = path.with_name("kickstarter-wayback-holds.ndjson")
    if not prior_hold_ref.exists():
        continue
    holds = {row["native_id"]: row for line in prior_hold_ref.open()
             if (row := json.loads(line)).get("reason") == "offer_not_resolved_by_original_story_or_reward"}
    for index, line in enumerate(path.open(), 1):
        row = json.loads(line)
        native = row.get("native_id")
        if native not in holds or (row["archive_url"], row["source_sha256"]) != (
                holds[native]["archive_url"], holds[native]["source_sha256"]):
            continue
        if project_url(row["original_url"]) != project_url(row["canonical_url"]):
            continue
        records[native][row["archive_url"], row["source_sha256"]] = (row, str(path), index)
    with path.open("rb") as binary:
        digest = sha256()
        for block in iter(lambda: binary.read(1_048_576), b""):
            digest.update(block)
    inputs[str(path)] = {
        "source_sha256": digest.hexdigest(), "eligible_native_holds": len(holds),
        "previous_hold_source": str(prior_hold_ref),
    }

resolved = defaultdict(list)
boundaries = Counter()
for native, observations in records.items():
    if len({(project_url(r["canonical_url"]), r["launch_utc"]) for r, _, _ in observations.values()}) != 1:
        boundaries["identity_or_launch_conflict"] += 1
        continue
    findings = [(r, path, i, capture_verdict(r)) for r, path, i in observations.values()]
    if any(v is None for *_, v in findings) or len({v["rule"] for *_, v in findings}) != 1:
        boundaries["incomplete_or_conflicting_production_evidence"] += 1
        continue
    row, path, line, verdict = findings[0]
    if "neocities" in row["title"].lower():
        boundaries["mixed_publishing_and_web_tool_offer"] += 1
        continue
    proof = {field: row[field] for field in ("native_id", "title", "launch_utc", "canonical_url",
             "archive_url", "source_sha256", "outcome_as_reported", "native_id_and_date_witness")}
    proof.update(platform="Kickstarter", status="excluded_verified_original_funded_offer",
                 previous_hold="offer_not_resolved_by_original_story_or_reward", **verdict)
    resolved[verdict["rule"]].append(proof)

audit = {
    "unique_unresolved_sources_reused": len(records), "sources": inputs,
    "decision_counts_before_native_ledger_replay": {key: len(rows) for key, rows in resolved.items()},
    "still_open_reasons": dict(boundaries),
    "sample": {key: random.Random("crowdfunding-0332").sample(rows,min(len(rows),16))
               for key, rows in resolved.items()},
}
with (work / "kickstarter-scoped-production-decisions.ndjson").open("w") as out:
    for row in sorted((row for rows in resolved.values() for row in rows),key=lambda r:r["native_id"]):
        print(json.dumps(row,ensure_ascii=False),file=out)
(work / "stocked-production-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print({k:v for k,v in audit.items() if k not in {"sample","sources"}})
