"""Summarize the adjudicated Ulule interval using original UTC launch years."""
from collections import Counter
import json
from pathlib import Path
import sys


def main():
    directory = Path(sys.argv[1])
    by_year = Counter()
    by_rule = Counter()
    native_ids = set()
    for path in sorted(directory.glob("ulule-*-decisions.ndjson")):
        with path.open() as file:
            for row in map(json.loads, file):
                native = row["native_id"]
                assert row["platform"] == "Ulule" and native not in native_ids
                native_ids.add(native)
                by_year[row["launch_utc"][:4]] += 1
                by_rule[row["rule"]] += 1
    assert sum(by_year.values()) == len(native_ids)
    (directory/"launch-years.json").write_text(json.dumps({
        "platform": "Ulule",
        "accepted_unique": len(native_ids),
        "by_utc_launch_year": dict(sorted(by_year.items())),
        "by_rule": dict(by_rule.most_common()),
    },ensure_ascii=False,indent=2)+"\n")


if __name__ == "__main__":
    main()
