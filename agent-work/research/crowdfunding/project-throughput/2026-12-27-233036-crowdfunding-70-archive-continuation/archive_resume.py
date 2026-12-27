"""Preserve changed captures, exact source rows and outstanding archived offers."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys

from startmen_cards import cards


def read_ndjson(path):
    if path.suffix == ".gz":
        with gzip.open(path, "rt") as source:
            yield from map(json.loads, source)
    else:
        with path.open() as source:
            yield from map(json.loads, source)


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def write_archive(path, rows):
    content = "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows)
    path.write_bytes(gzip.compress(content.encode(), mtime=0))


def main(folder, previous_folder, destination):
    previous_cursor = json.loads((previous_folder / "archive-queue-cursor.json").read_text())
    old_keys = {
        (row["tracker_id"], row["archive_capture"])
        for ref in previous_cursor["attempted_records"]
        for row in read_ndjson(previous_folder / Path(ref).name)
    }
    catalog = cards(folder / "resume-index.json")
    by_key = {(row["tracker_id"], row["archive_capture"]): row for row in catalog}
    raw = list(read_ndjson(folder / "startmen-resume-results.ndjson"))
    attempts = {(row["tracker_id"], row["archive_capture"]): row for row in raw}
    assert len(attempts) == len(raw) and attempts.keys() <= by_key.keys()
    assert not old_keys & attempts.keys()
    change_ids = {row["tracker_id"] for row in raw if row["status"] == "card_with_original_campaign_link"}
    holds = json.loads((folder / "scope-qa.json").read_text())["held_tracker_ids"]
    decided = {
        (row["platform"], str(row["native_id"]))
        for file in folder.glob("*-startmen-decisions.ndjson")
        for row in read_ndjson(file)
    }
    pending = {
        (row["platform"], str(row["native_id"])): row
        for row in read_ndjson(folder / "startmen-exact-unresolved.ndjson")
        if row["tracker_id"] in change_ids
    }
    for row in read_ndjson(folder / "startmen-provisional-decisions.ndjson"):
        key = row["platform"], str(row["native_id"])
        if key in decided or str(row["tracker_id"]) not in holds:
            continue
        pending[key] = dict(platform=row["platform"], native_id=row["native_id"],
                            tracker_id=row["tracker_id"], canonical_url=row["canonical_url"],
                            title=row["title"], source_ref=row["archive_url"],
                            reason=holds[str(row["tracker_id"])])
    remaining = [row for key, row in by_key.items() if key not in attempts]
    write_archive(folder / "alternate-captures-0000.ndjson.gz", raw[:450])
    write_archive(folder / "alternate-captures-0450.ndjson.gz", raw[450:])
    write_archive(folder / "alternate-captures-unattempted.ndjson.gz", remaining)
    write_archive(folder / "alternate-captures-holds.ndjson.gz", pending.values())
    observed = [row for row in read_ndjson(folder / "startmen-observed-in-scope.ndjson")
                if any(row["archive_url"] == attempt["archive_url"] for attempt in raw)]
    write_archive(folder / "alternate-captures-launch-witnesses.ndjson.gz", observed)
    errors = Counter(row["observed_error"] for row in raw if row["status"] == "retrieval_failed")
    audit = {
        "previous_archive_cursor_ref": previous_cursor["untouched_different_captures_ref"],
        "queued": len(catalog),
        "new_archival_reads_attempted": len(raw),
        "capture_outcomes": dict(Counter(row["status"] for row in raw)),
        "new_archival_capture_unique_campaign_links": len(change_ids),
        "new_captures_supply_full_enough_pitch": sum(len(row.get("pitch", "")) >= 36 for row in raw),
        "previous_capture_pairs_repeated": 0,
        "decisions": dict(Counter(platform for platform, _ in decided)),
        "unresolved": len(pending),
        "active_queue_remaining": len(remaining),
        "archive_transport_errors_by_returned_message": dict(errors),
        "new_positive_original_launch_witnesses": dict(Counter(row["platform"] for row in observed)),
        "snapshot_refs": [destination + "/" + name for name in (
            "alternate-captures-0000.ndjson.gz", "alternate-captures-0450.ndjson.gz",
            "alternate-captures-unattempted.ndjson.gz", "alternate-captures-holds.ndjson.gz",
            "alternate-captures-launch-witnesses.ndjson.gz")],
    }
    write_json(folder / "archive-queue-cursor.json", audit)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
