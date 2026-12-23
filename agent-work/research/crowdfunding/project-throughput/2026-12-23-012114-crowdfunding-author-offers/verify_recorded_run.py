"""Verify the stored crowdfunding run from a checkout of agent-operations."""

import argparse
from collections import Counter
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("summary", type=Path)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()
    summary = json.loads(args.summary.read_text(encoding="utf-8"))

    def read(ref):
        return json.loads((args.root / ref).read_text(encoding="utf-8"))

    observed = {}
    repeats = set()
    open_rows = 0
    historical_delta = 0
    for part in summary["batch_refs"]:
        if part.get("type") == "duplicate_reconciliation":
            proof = read(part["ref"])
            if "affected_rows" in proof:
                for correction in proof["affected_rows"]:
                    key = correction["key"]
                    assert observed[key] == correction["new_reference"], correction
                    prior = read(correction["original"]["ref"])
                    assert any(primary_key(row) == key for row in prior), correction
                    assert key not in repeats, key
                    repeats.add(key)
            historical_delta += part.get("baseline_adjustment", 0)
            continue
        rows = read(part["decisions_ref"])
        assert len(rows) == part["new_reviewed_unique"], part["decisions_ref"]
        for row in rows:
            key = primary_key(row)
            assert key not in observed, key
            assert row["basis"] and row["source_url"], key
            assert row["status"] in {"included", "excluded"}, key
            observed[key] = part["decisions_ref"]
        open_rows += len(read(part["pending_ref"]))

    throughput = summary["project_throughput"]
    corrected = {key for key in observed if key not in repeats}
    observed_by_platform = dict(Counter(key.split(":", 1)[0] for key in corrected))
    assert observed_by_platform == summary["increment_by_platform"], observed_by_platform
    baseline = summary["previous_reported_reviewed_unique"] + historical_delta
    assert baseline == summary["previous_reviewed_unique"], baseline
    assert len(corrected) == throughput["new_reviewed_unique"], len(corrected)
    assert baseline + len(corrected) == throughput["reviewed_unique"], throughput
    assert sum(summary["reviewed_by_platform"].values()) == throughput["reviewed_unique"]
    assert summary["open_rows_reported"] == open_rows, open_rows
    print(json.dumps({
        "verified_new_decisions": len(corrected),
        "repeated_current_rows": len(repeats),
        "historical_correction": historical_delta,
        "reviewed_total": throughput["reviewed_unique"],
        "saved_unresolved_rows": open_rows,
        "new_by_platform": observed_by_platform,
    }, ensure_ascii=False))


def primary_key(row):
    return f"{row['platform']}:{row['native_id']}"


if __name__ == "__main__":
    main()
