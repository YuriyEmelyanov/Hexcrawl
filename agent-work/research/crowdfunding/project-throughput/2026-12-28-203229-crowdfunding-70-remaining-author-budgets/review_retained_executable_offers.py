"""Reopen unresolved creator offers when a pledge confirms delivery of executable software."""
import argparse
from collections import Counter, defaultdict
import gzip
from hashlib import file_digest
import json
from pathlib import Path

from original_executable_pledge import executable_pledge
from screen_bulk_originals import MIXED, RPG_SIGNAL, evidence
from specific_manufactured_offers import manufactured_offer
from printed_play_components import printed_play
from brief_offer_witnesses import brief_offer


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def records(path):
    with path.open() as stream:
        yield from map(json.loads, stream)


def classify(record):
    corpus = " ".join((record["title"], record["blurb"], record["story"], *record["rewards"]))
    if MIXED.search(corpus):
        return None
    if proof := executable_pledge(record):
        return proof
    return None if RPG_SIGNAL.search(corpus) else brief_offer(record) or printed_play(record) or manufactured_offer(record)


def review(earlier, output):
    with gzip.open(output / "prior-replay-cache.json.gz", "rt") as stream:
        replay = json.load(stream)
    credited = {int(native) for platform, native in replay["native_keys"] if platform == "Kickstarter"}
    with gzip.open(output / "legacy-credited-native.json.gz", "rt") as stream:
        credited.update(map(int, json.load(stream)))
    eligible = defaultdict(list)
    versions = defaultdict(list)
    sources = {}
    open_digests = {}
    for previous in earlier:
        holds = previous / "kickstarter-bulk-open-holds.ndjson"
        open_digests[str(holds)] = digest(holds)
        for item in records(holds):
            native = item["native_id"]
            if item["reason"] == "original_scope_needs_verification" and native not in credited:
                eligible[native].append(item)
    for previous in earlier:
        for path in sorted(previous.glob("original-warcs-*.ndjson")):
            sources[str(path)] = digest(path)
            for record in records(path):
                if record.get("native_id") in eligible and not record.get("error"):
                    versions[record["native_id"]].append(record)

    resolved = []
    for native, archived in sorted(versions.items()):
        held = eligible[native]
        if len({item["route"] for item in held + archived}) != 1:
            continue
        if len({item["launch_utc"] for item in held + archived}) != 1:
            continue
        if not all(map(classify, archived)):
            continue
        original = next(
            (row for row in archived if any(row["source_sha256"] == item["source_sha256"] for item in held)),
            None,
        )
        if original:
            resolved.append({**evidence(original), **classify(original)})

    with (output / "retained-original-expense-decisions.ndjson").open("w") as stream:
        for row in resolved:
            print(json.dumps(row, ensure_ascii=False), file=stream)
    audit = {
        "source_sha256": sources,
        "original_open_records_sha256": open_digests,
        "prior_holds": len(eligible),
        "eligible_originals": len(versions),
        "rules": dict(Counter(row["rule"] for row in resolved)),
    }
    (output / "retained-expense-audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
    print({key: value for key, value in audit.items() if not key.endswith("sha256")})


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path)
    cli.add_argument("earlier", nargs="+", type=Path)
    args = cli.parse_args()
    review(args.earlier, args.output)
