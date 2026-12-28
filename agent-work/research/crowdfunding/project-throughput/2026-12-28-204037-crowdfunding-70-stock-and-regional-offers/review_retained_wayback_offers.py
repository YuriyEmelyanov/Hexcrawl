"""Resolve original Wayback holds with same-campaign software and hardware reward evidence."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

from original_executable_pledge import TABLETOP, executable_pledge
from printed_play_components import printed_play
from brief_offer_witnesses import brief_offer
from recover_bulk_captures import safe_route
from review_retained_executable_offers import digest, records
from screen_bulk_originals import MIXED, RPG_SIGNAL
from specific_manufactured_offers import MIXED as MANUFACTURED_MIXED, manufactured_offer

WITNESS_FIELDS = (
    "platform", "native_id", "title", "launch_utc", "canonical_url", "archive_url", "source_sha256",
    "capture", "index_file", "cdx_digest", "native_id_and_date_witness", "outcome_as_reported",
    "source_category", "prior_source_checkpoint", "retained_local_row",
)


def test(row):
    alternate = " ".join(
        text for field in ("alternate_blurbs", "alternate_topic_texts", "alternate_reward_texts")
        for text in row.get(field, [])
    )
    if MIXED.search(alternate) or TABLETOP.search(alternate):
        return None
    if proof := executable_pledge(row):
        return proof
    if RPG_SIGNAL.search(alternate) or MANUFACTURED_MIXED.search(alternate):
        return None
    return brief_offer(row) or printed_play(row) or manufactured_offer(row)


def review(earlier, output):
    with gzip.open(output / "prior-replay-cache.json.gz", "rt") as stream:
        replay = json.load(stream)
    credited = {int(native) for platform, native in replay["native_keys"] if platform == "Kickstarter"}
    with gzip.open(output / "legacy-credited-native.json.gz", "rt") as stream:
        credited.update(map(int, json.load(stream)))
    already_in_stage = {
        row["native_id"] for row in records(output / "retained-original-expense-decisions.ndjson")
    }
    population = {year: set(map(int, ids)) for year, ids in replay["named_population"].items()}
    case_file = output / "retained-wayback-manual-holds.json"
    manual = json.loads(case_file.read_text()) if case_file.exists() else {}
    frame = earlier / "retained-creator-unreviewed.ndjson"
    holds = earlier / "retained-creator-story-unresolved.ndjson"
    eligible = {row["native_id"]: row for row in records(holds) if row["native_id"] not in credited}
    results = []
    tested = 0
    for row in records(frame):
        native = row["native_id"]
        if native not in eligible or native in already_in_stage or str(native) in manual:
            continue
        held = eligible[native]
        day = row["launch_utc"]
        if native not in population[day[:4]]:
            continue
        if row["source_sha256"] != held["source_sha256"] or day != held["launch_utc"]:
            continue
        if not (route := safe_route(row["canonical_url"])) or route != safe_route(held["canonical_url"]):
            continue
        tested += 1
        if proof := test(row):
            results.append({**{field: row.get(field) for field in WITNESS_FIELDS}, **proof})

    assert len({row["native_id"] for row in results}) == len(results)
    with (output / "retained-wayback-manufactured-decisions.ndjson").open("w") as stream:
        for row in results:
            print(json.dumps(row, ensure_ascii=False), file=stream)
    audit = {
        "source_sha256": {str(frame): digest(frame), str(holds): digest(holds)},
        "known_unresolved_native_ids": len(eligible),
        "eligible_originals": tested,
        "specific_public_product_conflicts": manual,
        "decisions": dict(Counter(row["rule"] for row in results)),
    }
    (output / "retained-wayback-offer-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
    print(audit)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("earlier", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    review(args.earlier, args.output)
