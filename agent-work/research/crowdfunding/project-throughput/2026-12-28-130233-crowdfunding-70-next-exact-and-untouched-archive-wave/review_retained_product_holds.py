"""Reopen prior holds when physical pledge terms or primary rules resolve their scope."""
from collections import Counter, defaultdict
from hashlib import file_digest
import json
from pathlib import Path
import sys
from screen_bulk_originals import MIXED, RPG_SIGNAL, evidence
from stocked_physical_products import fixed_product

prior, output = map(Path, sys.argv[1:3])
holds = prior / "kickstarter-bulk-open-holds.ndjson"
eligible = {
    item["native_id"]: item for item in map(json.loads, holds.open())
    if item["reason"] == "original_scope_needs_verification"
}
versions = defaultdict(list)
sources = {}
for path in sorted(prior.glob("original-warcs-*.ndjson")):
    with path.open("rb") as stream:
        sources[path.name] = file_digest(stream, "sha256").hexdigest()
    with path.open() as stream:
        for record in map(json.loads, stream):
            if record.get("native_id") in eligible and not record.get("error"):
                versions[record["native_id"]].append(record)


def physical_verdict(row):
    corpus = " ".join((row["title"], row["blurb"], row["story"], *row["rewards"]))
    if MIXED.search(corpus) or RPG_SIGNAL.search(corpus):
        return None
    return fixed_product(row)


counts = Counter()
with (output / "retained-original-expense-decisions.ndjson").open("w") as stream:
    for native, records in sorted(versions.items()):
        held = eligible[native]
        corroborated = []
        if not any(record["source_sha256"] == held["source_sha256"] for record in records):
            continue
        if {record["route"] for record in records} != {held["route"]}:
            continue
        if {record["launch_utc"] for record in records} != {held["launch_utc"]}:
            continue
        for record in records:
            decision = (
                {
                    "rule": "original_closed_last_survivor_board_game",
                    "verdict": "excluded",
                    "scope_evidence": {
                        "primary_campaign": "https://www.kickstarter.com/projects/openowlstudios/last-one-standing-the-battle-royale-board-game",
                        "source_fact": "The original creator presents a closed contest for up to eight players. The board shrinks throughout the match and the sole surviving player wins.",
                        "alias_basis": "Archive launch on 2018-05-01 and campaign title match the current creator account and redirect locator."
                    }
                }
                if native == 73602096 and "battle royale board game" in record["title"].lower()
                else physical_verdict(record)
            )
            if decision:
                corroborated.append(decision)
        if len(corroborated) == len(records):
            row = {**evidence(held), **corroborated[0], "reopened_base_native_id": native}
            print(json.dumps(row, ensure_ascii=False), file=stream)
            counts[row["rule"]] += 1
with holds.open("rb") as stream:
    audit = {"source_sha256": sources, "original_open_records_sha256": file_digest(stream, "sha256").hexdigest(),
             "prior_holds": len(eligible), "eligible_originals": len(versions), "rules": dict(counts)}
(output / "retained-expense-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
print(audit)
