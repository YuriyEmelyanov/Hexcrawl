"""Verify progress and uniqueness for a reproducible crowdfunding research launch."""
import argparse
from collections import Counter
import json
from pathlib import Path
import reconcile


def verify(repo, starting_checkpoint, ending_checkpoint):
    audit, accepted = reconcile.replay(repo, ending_checkpoint)
    initial = reconcile.read(repo / starting_checkpoint)
    final = reconcile.read(repo / ending_checkpoint)
    starting_index = next(i for i, stage in enumerate(audit["audit"])
                          if stage["ref"] == starting_checkpoint.as_posix())
    stage_counts = Counter()
    for stage in audit["audit"][starting_index+1:]:
        assert not stage["duplicates"], stage
        assert stage["difference_stated_minus_rows"] == 0, stage
        stage_counts.update(stage["read_rows"])
    advertised = final["hourly_launch_delta"]
    assert advertised["starting_checkpoint"] == starting_checkpoint.as_posix()
    assert dict(stage_counts) == {p:n for p,n in advertised["platform_delta"].items() if n}
    read, known = (final["project_throughput"][k] for k in ("reviewed_unique","known_unique"))
    assert initial["project_throughput"]["reviewed_unique"] == advertised["reviewed_before"]
    correction = final.get("coverage_adjustment", {})
    adjusted = advertised.get("duplicate_counts_removed_from_prior_checkpoints", 0)
    if adjusted:
        assert adjusted == correction["deduplicated_rows"]
    if adjusted and final["project_throughput"].get("reviewed_adjustment", 0):
        rows = reconcile.read(repo/correction["ref"])
        keys = {(r["platform"],r["native_id"]) for r in rows}
        assert len(keys) == len(rows) == adjusted
        assert final["project_throughput"]["reviewed_adjustment"] == -adjusted
        cache = {}
        for row in rows:
            key = row["platform"],row["native_id"]
            for ref,position in (("first_ref","first_row"),("duplicate_ref","duplicate_row")):
                path = row[ref]
                if path not in cache:
                    dataset = reconcile.read(repo/path)
                    if isinstance(dataset,list):
                        cache[path]=dataset
                    elif "native_id" in dataset:
                        cache[path]=[dataset]
                    else:
                        cache[path]=next(dataset[k] for k in ("rows","verdicts","decisions","records") if k in dataset)
                assert reconcile.record_identity(cache[path][row[position]-1],path)[0] == key
    if adjusted and final["project_throughput"].get("reviewed_adjustment", 0):
        current_refs={stage["ref"] for stage in audit["audit"][starting_index+1:]}
        inside=sum(row["duplicate_summary"] in current_refs for row in rows)
        assert advertised["duplicate_counts_removed_from_this_launch"]==inside
        assert advertised["unique_new_decisions"]==sum(stage_counts.values())-inside
    assert read == initial["project_throughput"]["reviewed_unique"] + sum(stage_counts.values()) - adjusted
    assert sum(entry["minimum_known"] for entry in final["platform_coverage"]) == known
    assert sum(entry["reviewed"] for entry in final["platform_coverage"]) == read
    required = (7*known + 9)//10
    assert final["project_throughput"]["target_remaining"] == max(0,required-read)
    return {
        "reviewed_unique": read,
        "known_unique": known,
        "minimum_required": required,
        "remaining": max(0,required-read),
        "reviewed_this_launch": advertised.get("unique_new_decisions",sum(stage_counts.values())),
        "exact_duplicates_removed": adjusted,
        "new_reviewed_by_platform": dict(stage_counts - Counter({"Kickstarter":advertised.get("duplicate_counts_removed_from_this_launch",0)})),
        "duplicate_rows_this_launch": 0,
        "historic_duplicate_rows": len(audit["corrections"]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("starting_checkpoint",type=Path)
    parser.add_argument("ending_checkpoint",type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.repo,args.starting_checkpoint,args.ending_checkpoint),ensure_ascii=False))


if __name__ == "__main__":
    main()
