"""Recompute the correction and verify later counts against their published native ledgers."""
import argparse
from collections import Counter
import csv
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
FOLDER = Path("agent-work/research/crowdfunding/project-throughput/2026-12-26-175700-crowdfunding-65")
KNOWN_REF = FOLDER.parent / "2026-12-26-174002-crowdfunding-65/gamefound-known-launches.json"
def verify(repo, end):
    spec = spec_from_file_location("original_reconciliation", repo / FOLDER / "reconcile.py")
    if spec is None or spec.loader is None:
        raise ValueError(f"Cannot import {FOLDER / 'reconcile.py'}")
    original = module_from_spec(spec)
    spec.loader.exec_module(original)
    report = original.read(repo / FOLDER / "coverage-reconciliation.json")
    correction = original.read(repo / FOLDER / "summary.json")
    before = Path(correction["previous_checkpoint_ref"])
    tally, _ = original.replay(repo, before)
    with (repo / FOLDER / report["corrections_ref"]).open(newline="") as file:
        published = list(csv.DictReader(file))
    assert len(published) == len(tally["corrections"])
    refs, rules = report["csv_refs"], report["csv_first_rules"]
    fields = {"later_checkpoint_ref_index": "later_checkpoint", "later_ledger_ref_index": "later_ref",
              "first_ledger_ref_index": "first_ref"}
    for record, recomputed in zip(published, tally["corrections"], strict=True):
        assert record["platform"] == recomputed["platform"]
        assert record["native_id"] == str(recomputed["native_id"])
        assert rules[int(record["first_rule_index"])] == recomputed["first_rule"]
        for left, right in fields.items():
            assert refs[int(record[left])] == recomputed[right]
        for field in ("later_row", "first_row"):
            assert int(record[f"{field}_1_based"]) == recomputed[field]
    later, _ = original.replay(repo, end)
    assert later["corrections"] == tally["corrections"]
    checkpoint = original.read(repo / end)
    total = checkpoint["project_throughput"]["reviewed_unique"]
    within_start = correction["hourly_launch_delta"]["reviewed_before"]
    corrections = Counter(record["platform"] for record in published)
    assert correction["project_throughput"]["reviewed_adjustment"] == -sum(corrections.values())
    baseline = original.read(repo / before)
    assert correction["project_throughput"]["reviewed_unique"] == (
        baseline["project_throughput"]["reviewed_unique"] - sum(corrections.values())
    )
    launch = dict(correction["hourly_launch_delta"]["platform_delta"])
    found = False
    for stage_path, stage in original.checkpoint_chain(repo, end):
        if stage_path == FOLDER / "summary.json":
            found = True
            continue
        if not found:
            continue
        for platform, count in stage["new_decisions_by_platform"].items():
            launch[platform] += count
    assert found and sum(launch.values()) == total - within_start
    assert launch == checkpoint["hourly_launch_delta"]["platform_delta"]
    assert sum(x["reviewed"] for x in checkpoint["platform_coverage"]) == total
    known = checkpoint["project_throughput"]["known_unique"]
    assert known == sum(x["minimum_known"] for x in checkpoint["platform_coverage"])
    gamefound = original.read(repo / KNOWN_REF)
    assert len({r["native_id"] for r in gamefound["rows"]}) == 22
    assert gamefound["new_total_known"] == known
    required = (13 * known + 19) // 20
    assert checkpoint["project_throughput"]["target_remaining"] == required - total
    return {"reviewed":total,"known":known,"remaining_to_65":required-total,
            "corrected_duplicates":sum(corrections.values()),"valid_new":sum(launch.values()),
            "valid_new_by_platform":launch}
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("end_checkpoint", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.repo,args.end_checkpoint), ensure_ascii=False))
if __name__ == "__main__":
    main()
