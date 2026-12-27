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
    with path.open(encoding="utf-8") as file:
        rows=[json.dumps(json.loads(line),ensure_ascii=True) for line in file if line.strip()]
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
known = throughput["known_unique"]
target = (13*known+19)//20
summary = directory+"/summary.json"
throughput.update(reviewed_unique=reviewed, new_reviewed_unique=sum(delta.values()),
                  recorded_at=recorded, evidence_ref=summary, reviewed_adjustment=0,
                  known_coverage_percent=100*reviewed/known, target_remaining=target-reviewed)
for row in report["platform_coverage"]:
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
              method_audit={"new_known":0, "native_and_route_guard":directory+"/replay-audit.json",
                            "reviewed_scope_evidence":directory+"/material-checks.json",
                            "hold_refs":hold_refs, "early_archive_pool":65535, "early_reviewed_rows":380,
                            "ulule_pool":3234, "ulule_reviewed_rows":430,
                            "ulule_hold_repair_ref":report["next"]["ulule"]["hold_repair"]},
              hourly_launch_delta={"starting_checkpoint":launch["starting_checkpoint"],
                                   "reviewed_before":launch["reviewed_before"],
                                   "reviewed_added":sum(combined_delta.values()),"platform_delta":dict(combined_delta)})
report["next"]["ulule"].update(latest_guarded_pool_size_before=3234, latest_guarded_pool_size_after=2804,
    latest_selector=directory+"/ulule_prepare.py", latest_ledger=next(x for x in decision_refs if "/ulule-" in x),
    next="Rebuild the Ulule guard and resume 2,804 longer previews remaining in this source. Preserve the Unicode-repaired hold ledger.")
report["next"]["kickstarter"].update(latest_builder=directory+"/select.py",
    latest_ledger=next(x for x in decision_refs if "/kickstarter-" in x),
    next="Rebuild the native guard for approximately 65,155 early 2010–2018 longer previews after the last 380-row slice. Exclude reviewed and unresolved IDs from ordinary sampling. Reopen scope holds only with affirmative evidence.")
report["next"]["kickstarter"]["latest_guarded_pool_size_before"]=65535
report["next"]["kickstarter"]["early_pool_after_slice_estimate"]=65155
report["next"].update(latest_title_pitch_review=directory, reconciliation_program=directory+"/reconcile.py",
                      iteration_verifier=directory+"/verify_iteration.py")

def write(path, value):
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n")

write(folder/"summary.json",report)
write(folder/"publication.json", {"publish": decision_refs+hold_refs,"total":reviewed,
                                  "known":known,"new":dict(delta),"summary":summary})
