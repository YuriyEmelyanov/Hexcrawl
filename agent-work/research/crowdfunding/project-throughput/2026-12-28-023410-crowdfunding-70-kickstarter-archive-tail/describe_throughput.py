"""Measure usable campaign evidence and throughput against the initial stage."""
import json
from datetime import datetime, timezone
from pathlib import Path
import sys

folder=Path(sys.argv[1])
finished=datetime.fromisoformat(sys.argv[2])
before=Path(sys.argv[3])
summary=json.loads((folder/"summary.json").read_text())
prior_summary=json.loads((before/"summary.json").read_text())

def stage_start(label):
    return datetime.strptime(label[:17],"%Y-%m-%d-%H%M%S").replace(tzinfo=timezone.utc)

stage_minutes=(finished-stage_start(summary["run_id"])).total_seconds()/60
stage=json.loads((folder/"archive-cursor.json").read_text())
prior=json.loads((before/"archive-cursor.json").read_text())
prior_stop=datetime.fromisoformat(prior_summary["recorded_at"])
prior_minutes=(prior_stop-stage_start(prior_summary["run_id"])).total_seconds()/60
prior_n=prior_summary["project_throughput"]["new_reviewed_unique"]
replay=json.loads((folder/"replay-audit.json").read_text())
archive_n=replay.get("kickstarter-wayback-decisions.ndjson",{}).get("accepted",0)
stock_n=replay.get("kickstarter-fixed-physical-decisions.ndjson",{}).get("accepted",0)
attempts=stage["attempt_ref_counts"]["source-attempts_count"]
prior_attempts=prior["attempt_ref_counts"]["source-attempts_count"]
choices={
    "archived_description_subpage_current":{
        "original_locator_attempts":attempts,"new_native_campaign_verdicts":archive_n,
        "decisions_per_attempt":archive_n/attempts if attempts else None,
        "combined_stage_elapsed_minutes":stage_minutes,
        "archive_only_verdicts_per_stage_minute":archive_n/stage_minutes if stage_minutes else None,
        "remaining_already_prepared":stage["attempt_ref_counts"]["untouched-captures_count"],
        "additional_disjoint_early_locators":stage["attempt_ref_counts"]["next-capture-queue_count"],
    },
    "prior_archived_base_page":{
        "original_locator_attempts":prior_attempts,"new_native_campaign_verdicts":prior_n,
        "decisions_per_attempt":prior_n/prior_attempts,"stage_elapsed_minutes":prior_minutes,
        "verdicts_per_stage_minute":prior_n/prior_minutes,
        "ref":prior_summary["checkpoint_ref"],
    },
    "reuse_stocked_creator_pitches":{"new_native_campaign_verdicts":stock_n,
        "unreviewed_candidates_screened":json.loads((folder/"fixed-physical-audit.json").read_text())["native_unreviewed_input_count"]},
}
print(json.dumps(choices,indent=2))
