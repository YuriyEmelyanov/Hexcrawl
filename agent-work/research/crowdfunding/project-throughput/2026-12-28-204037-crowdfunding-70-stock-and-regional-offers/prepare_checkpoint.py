"""Build the scoped crowdfunding checkpoint from audited ledgers and the previous summary."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys

folder = Path(sys.argv[1])
previous = Path(sys.argv[2])
base_sha, run_id, started, recorded = sys.argv[3:7]
root = "agent-work/research/crowdfunding/project-throughput"
directory = root + "/" + run_id
report = json.loads(previous.read_text())
audit = json.loads((folder/"replay-audit.json").read_text())
delta = Counter()
decision_refs = []
hold_refs = []
for path in sorted(folder.glob("*-*.ndjson")):
    if path.name not in audit and not path.name.endswith("-holds.ndjson"):
        continue
    with path.open(encoding="utf-8") as file:
        rows=[json.dumps(json.loads(line),ensure_ascii=True) for line in file if line.strip()]
    chunks = []
    for position in range(0, len(rows), 300):
        filename = f"{path.stem}-{position}.ndjson.gz"
        (folder/filename).write_bytes(gzip.compress(("\n".join(rows[position:position+300])+"\n").encode(),mtime=0))
        chunks.append(directory+"/"+filename)
    if path.name in audit:
        for line in rows:
            delta[json.loads(line)["platform"]] += 1
        decision_refs.extend(chunks)
    else:
        hold_refs.extend(chunks)

throughput = report["project_throughput"]
start_reviewed = throughput["reviewed_unique"]
correction_path = folder/"legacy-credit-matches.ndjson"
corrections = [json.loads(line) for line in correction_path.open()] if correction_path.exists() else []
adjustments = Counter(row["platform"] for row in corrections)
assert len({(r["platform"],r["native_id"]) for r in corrections}) == len(corrections)
reviewed = start_reviewed + sum(delta.values()) - len(corrections)
population_file = folder / "population-update.json"
population = json.loads(population_file.read_text()) if population_file.exists() else None
population_delta = 0
if population:
    population_ref = directory + "/" + population_file.name
    for row in report["platform_coverage"]:
        revised = population["platforms"].get(row["platform"])
        if revised:
            assert row["minimum_known"] == revised["previous_minimum"], row["platform"]
            population_delta += revised["new_minimum"] - revised["previous_minimum"]
            row.update(minimum_known=revised["new_minimum"], source=population_ref)
    assert population_delta == population["adjustment"]
    throughput["known_unique_evidence_ref"] = population_ref
known = throughput["known_unique"] + population_delta
assert known == sum(row["minimum_known"] for row in report["platform_coverage"])
target = (7*known+9)//10
summary = directory+"/summary.json"
throughput.update(reviewed_unique=reviewed, new_reviewed_unique=sum(delta.values()),
                  recorded_at=recorded, evidence_ref=summary, reviewed_adjustment=-len(corrections), known_unique=known,
                  target_percent=70,known_coverage_percent=100*reviewed/known, target_remaining=max(0,target-reviewed))
for row in report["platform_coverage"]:
    row["reviewed"] += delta[row["platform"]] - adjustments[row["platform"]]
    row["percent_known"] = 100*row["reviewed"]/row["minimum_known"]
non_ks = [row for row in report["platform_coverage"] if row["platform"]!="Kickstarter"]
not_ks_reviewed = sum(row["reviewed"] for row in non_ks)
not_ks_known = sum(row["minimum_known"] for row in non_ks)
report["other_eight"] = {"reviewed":not_ks_reviewed,"minimum_known":not_ks_known,
                        "percent_known":100*not_ks_reviewed/not_ks_known}
previous_ref = previous.relative_to("batch70/repo").as_posix()
launch = report["hourly_launch_delta"]
combined_delta = Counter(launch["platform_delta"])
combined_delta.update(delta)
if launch["starting_checkpoint"] != previous_ref and start_reviewed == int(sys.argv[7]):
    launch = {"starting_checkpoint": previous_ref, "reviewed_before": start_reviewed,
              "platform_delta": {}}
    combined_delta = Counter(delta)
planned = json.loads((folder/"method.json").read_text())
report.update(run_id=run_id, baseline_sha=base_sha, started_at=started, recorded_at=recorded,
              previous_checkpoint_ref=previous_ref, checkpoint_ref=summary, decision_refs=decision_refs,
              continuation_ref=directory+"/public-warc-cursor.json",
              new_decisions_by_platform=dict(delta),
              new_candidate_holds=directory+"/material-checks.json",
              method_audit={**planned["method_audit"], "new_known":population_delta,
                            "native_and_route_guard":directory+"/replay-audit.json",
                            "reviewed_scope_evidence":directory+"/material-checks.json",
                            "hold_refs":hold_refs},
              hourly_launch_delta={"starting_checkpoint":launch["starting_checkpoint"],
                                   "reviewed_before":launch["reviewed_before"],
                                   "reviewed_added":sum(combined_delta.values()),"platform_delta":dict(combined_delta)})
if corrections:
    correction_ref = directory+"/legacy-credit-matches.ndjson.gz"
    throughput["reconciliation_ref"] = directory+"/legacy-credit-audit.json"
    report["coverage_adjustment"] = {
        "ref": correction_ref, "deduplicated_rows": len(corrections),
        "by_platform": dict(adjustments),
        "method": "Each later decision has the same platform plus native ID as a separately credited earlier row. Skip duplicates already resolved by the original replay."
    }
    current_run_refs = set()
    ref = previous_ref
    while ref != launch["starting_checkpoint"]:
        assert ref not in current_run_refs, ref
        current_run_refs.add(ref)
        prior_summary = json.loads((Path("batch70/repo") / ref).read_text())
        ref = prior_summary["previous_checkpoint_ref"]
    inside = Counter(r["platform"] for r in corrections if r["duplicate_summary"] in current_run_refs)
    removed_total = len(corrections) + launch.get("duplicate_counts_removed_from_prior_checkpoints",0)
    removed_this_launch = sum(inside.values()) + launch.get("duplicate_counts_removed_from_this_launch",0)
    earlier_inside = Counter(launch.get("duplicates_removed_this_launch_by_platform",{}))
    if not earlier_inside and launch.get("duplicate_counts_removed_from_this_launch",0):
        prior_adjustment= json.loads((Path("batch70/repo") / previous_ref).read_text())["coverage_adjustment"]
        for row in map(json.loads,gzip.open(Path("batch70/repo")/prior_adjustment["ref"],"rt")):
            if row["duplicate_summary"] in current_run_refs:
                earlier_inside[row["platform"]]+=1
    earlier_inside.update(inside)
    assert sum(earlier_inside.values())==removed_this_launch
    report["hourly_launch_delta"].update(
        duplicate_counts_removed_from_prior_checkpoints=removed_total,
        duplicate_counts_removed_from_this_launch=removed_this_launch,
        duplicates_removed_this_launch_by_platform=dict(earlier_inside),
        unique_new_decisions=sum(combined_delta.values())-removed_this_launch,
        net_reviewed_change=sum(combined_delta.values())-removed_total)
elif launch.get("duplicate_counts_removed_from_prior_checkpoints",0):
    inside = launch.get("duplicate_counts_removed_from_this_launch",0)
    removed = launch["duplicate_counts_removed_from_prior_checkpoints"]
    report["hourly_launch_delta"].update(
        duplicate_counts_removed_from_prior_checkpoints=removed,
        duplicate_counts_removed_from_this_launch=inside,
        unique_new_decisions=sum(combined_delta.values())-inside,
        net_reviewed_change=sum(combined_delta.values())-removed)
if population:
    report["population_update_ref"] = population_ref
    report["population_new_by_platform"] = {
        label: entry["new_minimum"] - entry["previous_minimum"]
        for label, entry in population["platforms"].items()
    }
else:
    report.pop("population_update_ref", None)
    report.pop("population_new_by_platform", None)
for label, props in planned["updates"].items():
    report["next"].setdefault(label, {}).update(props)
report["next"].update(stage="coverage_70_percent",continue_from="Continue archived evidence batches towards 70%. Recompute v8 at the threshold.",latest_title_pitch_review=directory, reconciliation_program=directory+"/reconcile.py",
                      iteration_verifier=directory+"/verify_iteration.py")

report["next"]["v8"]["status"] = (
    "coverage_at_least_70_percent_ranking_pending" if 10 * reviewed >= 7 * known
    else "coverage_below_70_percent"
)
evidence_refs = report["next"]["v8"].setdefault("candidate_evidence_refs", [])
if (folder/"mad-lands-event-evidence.json").exists():
    evidence_refs.append(directory + "/mad-lands-event-evidence.json")

for filename in ("regional-review.json", "map-offer-evidence.json", "bitter-reach-evidence.json", "hex-dek-followup-evidence.json", "dotdungeon-publisher-evidence.json", "fearsome-wilderness-publisher-evidence.json", "runewild-publisher-evidence.json", "inkwell-encounter-decks-evidence.json", "location-cards-evidence.json", "cloudbreaker-alpha-evidence.json", "righteous-vow-5-evidence.json", "backerkit-holiday-evidence.json", "gooey-duunix-evidence.json"):
    if (folder/filename).exists() and directory+"/"+filename not in evidence_refs:
        evidence_refs.append(directory+"/"+filename)
cavemaster=(
    root+"/2026-12-28-065259-crowdfunding-70-kickstarter-remaining-original-captures/"
    "cavemaster-primary-evidence.json"
)
if (Path("batch70/repo")/cavemaster).exists() and cavemaster not in evidence_refs:
    evidence_refs.append(cavemaster)

def write(path, value):
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n")

v7 = root + "/2026-12-27-013002-crowdfunding-65/summary.json"
checkpoint_chain = []
visited = set()
index_row = report
while index_row["checkpoint_ref"] != v7:
    ref = index_row["checkpoint_ref"]
    assert ref not in visited, ref
    visited.add(ref)
    checkpoint_chain.append({
        "checkpoint":ref,"material_review":index_row.get("new_candidate_holds"),
        "decision_refs":index_row.get("decision_refs",[]),
        "population_update":index_row.get("population_update_ref"),
    })
    index_row = json.loads((Path("batch70/repo") / index_row["previous_checkpoint_ref"]).read_text())
write(folder/"post-v7-evidence-index.json",{
    "baseline_checkpoint":v7,
    "baseline_rankings":report["next"]["v8"]["v7_baseline"]+"/rankings.json",
    "baseline_pinned_commit":"6670c0eda88ea59aba471c542d3b10c1bbeff027",
    "checkpoint_count":len(checkpoint_chain),"checkpoints":checkpoint_chain[::-1],
    "status":"Evidence directory only. Each source and attribution needs validation before use in the four proposed v8 rankings.",
})
report["next"]["v8"]["post_v7_checkpoint_index"]=directory+"/post-v7-evidence-index.json"

write(folder/"summary.json",report)
write(folder/"publication.json", {"publish": decision_refs+hold_refs,"total":reviewed,
                                  "known":known,"new":dict(delta),"summary":summary})
