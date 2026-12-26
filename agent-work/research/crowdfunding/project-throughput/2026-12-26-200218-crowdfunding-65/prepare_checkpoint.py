"""Build the scoped crowdfunding checkpoint from audited ledgers and the previous summary."""
from collections import Counter
import json
from pathlib import Path
import sys
import re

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
    rows = path.read_text().splitlines()
    chunks = []
    for position in range(0, len(rows), 95):
        filename = f"{path.stem}-{position}.ndjson"
        (folder/filename).write_text("\n".join(rows[position:position+95])+"\n")
        chunks.append(directory+"/"+filename)
    if path.name in audit:
        for line in rows:
            delta[json.loads(line)["platform"]] += 1
        decision_refs.extend(chunks)
    else:
        hold_refs.extend(chunks)

throughput = report["project_throughput"]
start_reviewed = throughput["reviewed_unique"]
reviewed = start_reviewed + sum(delta.values())
population = json.loads((folder/"holiday-population.json").read_text())
assert population["previous_known"]==throughput["known_unique"]
known = population["known"]
target = (13*known+19)//20
summary = directory+"/summary.json"
throughput.update(reviewed_unique=reviewed, new_reviewed_unique=sum(delta.values()),
                  recorded_at=recorded, evidence_ref=summary, reviewed_adjustment=0,
                  known_unique=known, known_unique_evidence_ref=directory+"/holiday-population.json",
                  known_coverage_percent=100*reviewed/known, target_remaining=target-reviewed)
for row in report["platform_coverage"]:
    if row["platform"]=="BackerKit":
        assert row["minimum_known"]==population["previous_platform_known"]
        row["minimum_known"]=population["platform_known"]
        row["source"]=directory+"/holiday-population.json"
    row["reviewed"] += delta[row["platform"]]
    row["percent_known"] = 100*row["reviewed"]/row["minimum_known"]
non_ks = [row for row in report["platform_coverage"] if row["platform"]!="Kickstarter"]
not_ks_reviewed = sum(row["reviewed"] for row in non_ks)
not_ks_known = sum(row["minimum_known"] for row in non_ks)
report["other_eight"] = {"reviewed":not_ks_reviewed,"minimum_known":not_ks_known,
                        "percent_known":100*not_ks_reviewed/not_ks_known}
previous_ref = previous.relative_to("hex-source").as_posix()
launch = report["hourly_launch_delta"]
combined_delta = Counter(launch["platform_delta"])
combined_delta.update(delta)
report.update(run_id=run_id, baseline_sha=base_sha, started_at=started, recorded_at=recorded,
              previous_checkpoint_ref=previous_ref, checkpoint_ref=summary, decision_refs=decision_refs,
              new_decisions_by_platform=dict(delta),
              new_candidate_holds=directory+"/material-checks.json",
              method_audit={"new_known":population["new_known"], "native_and_route_guard":directory+"/replay-audit.json",
                            "reviewed_scope_evidence":directory+"/material-checks.json",
                            "hold_refs":hold_refs, "early_archive_pool":66015, "early_reviewed_rows":250,
                            "ulule_pool":3839, "ulule_reviewed_rows":310,
                            "backerkit_roster":directory+"/holiday-population.json"},
              hourly_launch_delta={"starting_checkpoint":launch["starting_checkpoint"],
                                   "reviewed_before":launch["reviewed_before"],
                                   "reviewed_added":sum(combined_delta.values()),"platform_delta":dict(combined_delta)})
report["next"]["ulule"].update(latest_guarded_pool_size_before=3839,
    latest_selector=directory+"/ulule_prepare.py", latest_ledger=next(x for x in decision_refs if "/ulule-" in x),
    next="Rebuild the Ulule guard and resume the remaining author previews. The source recorded empty long introductions.")
report["next"]["kickstarter"].update(latest_builder=directory+"/select.py",
    latest_ledger=decision_refs[0],
    next="Rebuild the native guard before choosing the next early long or short title/preview slice. Small short previews require explicit self-contained evidence.")
report["next"]["backerkit"]={"latest_campaign_evidence":directory+"/holiday-population.json",
    "continuation":"A first-party event roster contains 217 projects. Use dated native cards individually or a reconciled roster; mixed portfolios require a thematic check before accepting."}
report["next"].update(latest_title_pitch_review=directory, reconciliation_program=directory+"/reconcile.py",
                      iteration_verifier=directory+"/verify_iteration.py")

def write(path, value):
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n")

write(folder/"summary.json",report)
write(folder/"publication.json", {"publish": decision_refs+hold_refs,"total":reviewed,
                                  "known":known,"new":dict(delta),"summary":summary})
