"""Write the checked next steps and cumulative archive cursor for the current launch."""
import json
from pathlib import Path
import sys

w, old, source, prior_ulule, stage6 = map(Path,sys.argv[1:6])
run, ref, records_timestamp = sys.argv[6:9]
stats=json.loads((w/"ulule-requests-processed.json").read_text())
starting=json.loads((stage6/"population-update.json").read_text())
verified=json.loads((w/"ulule-continuation-qa.json").read_text())
previous=json.loads(old.read_text())
cursor=stats["last_position"]
credited_guard={
    row["native_id"] for p in (prior_ulule/"ulule-format-decisions.ndjson",prior_ulule/"ulule-extra-decisions.ndjson",Path("batch70/next4/ulule-bounded-decisions.ndjson"))
    for row in map(json.loads,p.open())
}
queue=sum(row["native_id"] not in credited_guard for row in map(json.loads,source.open()))
assert cursor<=queue
refs=previous["next"]["v8"]["candidate_evidence_refs"]+[ref+"/material-checks.json"]
continuation={
    "status":"partial_coverage_continuation_ready",
    "stage":"coverage_70_percent",
    "run_id":run,
    "recorded_at":records_timestamp,
    "last_successful_step":"Source-checked unique Kickstarter and Ulule campaign decisions, regional product cases, and saved Ulule native API request cursor.",
    "failed_operation":{"tool":"curl","operation":"retrieve selected public project details","source":"https://api.ulule.com/v1/projects/{native_id}"},
    "observed_error":"The affected invocations reported curl timeout or status 000 without a server response. Exact codes and IDs are in the per-row request snapshots.",
    "cause_status":"unknown",
    "stop_reason":"The saved project count remains below 70%. The remaining original source corpus requires another research stage under the run budget.",
    "saved_results": [ref+"/summary.json",ref+"/report.md",ref+"/material-checks.json",
                      ref+"/ulule-requests-processed.json",ref+"/ulule-continuation-cursor.ndjson.gz"],
    "needs_owner_action": False,
    "known_at_launch_start":previous["project_throughput"]["known_unique"]-starting["adjustment"],
    "ulule_archive_requests_completed":cursor,
    "ulule_archive_queue_size":queue,
    "ulule_archive_next_position":cursor+1 if cursor<queue else None,
    "exact_continuation": {
        "Ulule": "Retain the existing sorted native request stream and start at the next position. Revisit transient failures separately. Previously held thematic cases can be credited only after stronger funding and offer evidence.",
        "Kickstarter":"Reconcile the remaining grouped source rows in the most productive archived batches. The earlier merged archive index identifies the original row sources and excludes previously reviewed native identities.",
        "v8":"Use the verified campaign ledger and the fixed v7 calibration only after the integer threshold is met. Compare all four ranking top-20 lists with v7 and retain proof before stopping."
    },
    "ulule_new_detail_dispositions":verified["stats"]
}
method={"method_audit":{
    "Kickstarter":"Positive campaign text from the frozen source archive identifies a numbered print volume, fixed screen/stage production, practical product, detailed closed-game mechanism, or computer game with an explicit digital action. The case table separately identifies regional tabletop scope from creator sources.",
    "Ulule":"Keep the distinct original dated native ID and project URL. Review full creator descriptions and separate funding-use text. Manual cases adjudicate the actual funded object where an incidental product noun would mislabel it.",
},
"updates":{
    "Ulule":{"last_archive_request_position":cursor,"archive_resume_next_position":continuation["ulule_archive_next_position"],"archive_request_queue_size":queue,"full_detail_source":"https://api.ulule.com/v1/projects/{native_id}","next":continuation["exact_continuation"]["Ulule"]},
    "Kickstarter":{"next":continuation["exact_continuation"]["Kickstarter"]},
    "v8":{"candidate_evidence_refs":refs,"scope_mapping_ref":ref+"/v8-evidence-mapping.json"}
}}
for name,data in (("continuation.json",continuation),("method.json",method)):
    (w/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
