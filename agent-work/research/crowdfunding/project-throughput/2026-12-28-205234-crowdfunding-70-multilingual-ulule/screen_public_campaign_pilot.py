"""Preserve original-page identity and screen independently verified pilot rows."""
import gzip
import json
from pathlib import Path
import sys

from screen_bulk_originals import choose


def write_record(stream, record):
    stream.write(json.dumps(record, ensure_ascii=False) + "\n")


def main(root):
    source = root / "public-original-pilot.ndjson"
    audit_path = root / "public-original-pilot-audit.json"
    audit = json.loads(audit_path.read_text())
    decisions_count = 0
    with (
        source.open() as records,
        gzip.open(root / "public-original-pilot-attempts-00000.ndjson.gz", "wt") as attempts,
        (root / "public-original-scope-decisions.ndjson").open("w") as decisions,
    ):
        for row in map(json.loads, records):
            identity = {key: value for key, value in row.items() if key not in {"story", "rewards"}}
            write_record(attempts, {
                **identity,
                "original_story_chars": len(row.get("story", "")),
                "native_reward_descriptions": len(row.get("rewards", [])),
            })
            if row.get("source_witness") != "original_current_project":
                continue
            if decision := choose(row):
                write_record(decisions, {**identity, **decision, "source_url": row["canonical_url"]})
                decisions_count += 1
    audit["definitive_decisions_before_global_dedup"] = decisions_count
    audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
