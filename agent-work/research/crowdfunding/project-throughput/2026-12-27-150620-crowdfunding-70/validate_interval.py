"""Audit the immutable request range against the dated input queue."""
from collections import Counter
import json
from pathlib import Path
import sys


def main():
    source, queue, output = map(Path, sys.argv[1:4])
    prior = dict()
    for line in queue.open():
        row = json.loads(line)
        assert row["queue_position"] not in prior
        prior[row["queue_position"]] = row
    seen = set()
    states = Counter()
    count = 0
    with source.open() as file:
        for line in file:
            row = json.loads(line)
            queued = prior[row["queue_position"]]
            native = row["native_id"]
            assert native == queued["native_id"] and native not in seen
            assert row["source_url"] == f"https://api.ulule.com/v1/projects/{native}"
            if row["status"] == "retrieved":
                assert row["launch_utc"] == queued["launch_utc"]
                assert row["canonical_url"] == queued["canonical_url"] and row["body_hash"]
            seen.add(native)
            states[row["status"]] += 1
            count += 1
    output.write_text(json.dumps({"paired_native_ids":count,"statuses":states},indent=2)+"\n")


if __name__ == "__main__":
    main()
