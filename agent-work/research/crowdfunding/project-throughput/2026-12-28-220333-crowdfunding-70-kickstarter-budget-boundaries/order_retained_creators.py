"""Prioritize verified alternate and earlier creator pages in a retained WARC queue."""
import argparse
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument("predecessor", type=Path)
    parser.add_argument("priority_count", type=int)
    args = parser.parse_args()
    alternatives = args.predecessor / "alternate-richer-capture-choices.ndjson.gz"
    alternate_routes = set()
    if alternatives.exists():
        with gzip.open(alternatives, "rt") as source:
            alternate_routes = {row["route"] for row in map(json.loads, source)}
    active = args.work / "overlap-cursor.ndjson"
    continuation = args.work / "unstarted-comparison-queue.ndjson"
    old_active = active.read_bytes()
    old_continuation = continuation.read_bytes()
    combined = [json.loads(line) for part in (old_active, old_continuation) for line in part.splitlines()]

    previous_audit = args.predecessor / "bulk-screen-audit.json"
    previous = json.loads(previous_audit.read_text()) if previous_audit.exists() else {}
    by_collection = previous.get("by_collection", {})
    by_collection_suffix = previous.get("by_collection_suffix", {})

    def reliable_source(row):
        group = row["collection"]
        suffix = row["suffix"] or "root"
        samples = (by_collection_suffix.get(group, {}).get(suffix, {}),
                   by_collection.get(group, {}))
        for sample in samples:
            verified = sample.get("verified_native_launches", 0)
            if verified >= 20:
                return 2 * sample.get("creator_story_ge_150_chars", 0) >= verified
        return row["timestamp"][:6] < "201912"

    def by_available_evidence(row):
        return (
            row["route"] not in alternate_routes,
            not reliable_source(row),
            not bool(row.get("frame_native_id")),
            row["suffix"] != "description",
            row["route"],
        )

    combined.sort(key=by_available_evidence)
    prioritized = combined[:args.priority_count]
    assert len({row["route"] for row in combined}) == len(combined)
    for path, part in ((active, prioritized), (continuation, combined[args.priority_count:])):
        path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in part))
    audit_path = args.work / "selection-audit.json"
    audit = json.loads(audit_path.read_text())
    audit.update(
        selected=len(prioritized),
        selected_sha256=sha256(active.read_bytes()).hexdigest(),
        selected_exact_hints=sum(bool(row.get("frame_native_id")) for row in prioritized),
        archive_ordering={
            "previous_selected_sha256": sha256(old_active).hexdigest(),
            "previous_continuation_sha256": sha256(old_continuation).hexdigest(),
            "remaining_queue_sha256": sha256(continuation.read_bytes()).hexdigest(),
            "earlier_body_evidence": str(previous_audit),
            "selected_alternate_rich_captures": sum(row["route"] in alternate_routes for row in prioritized),
            "selected_by_archive_year": dict(sorted(Counter(row["timestamp"][:4] for row in prioritized).items())),
        },
    )
    audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
    print(audit["archive_ordering"], flush=True)


if __name__ == "__main__":
    main()
