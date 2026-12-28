#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
dir="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-075854-crowdfunding-70-kickstarter-original-story-recovery/summary.json"

python "$root/package_current_evidence.py" "$root" batch70/next69
python "$root/reconcile_pending.py" batch70/repo "$previous" \
    "$root/original-product-decisions.ndjson" \
    "$root/original-stock-pitch-decisions.ndjson" \
    "$root/original-match-objectives-decisions.ndjson" \
    "$root/original-ulule-expense-decisions.ndjson" \
    "$root/original-boomstarter-activity-decisions.ndjson" \
    "$root/original-regional-context-decisions.ndjson" > "$root/replay-audit.json"

now="$(date -u +%FT%TZ)"
python "$root/prepare_checkpoint.py" "$root" "batch70/repo/$previous" "$base" "$id" "$started" "$now" 524373
python "$root/render_report.py" "$root" "batch70/repo/$launch_previous"
mkdir -p "batch70/repo/$dir"
cp "$root/summary.json" "$root/"*.ndjson.gz "batch70/repo/$dir/"
python "$root/verify_iteration.py" batch70/repo "$launch_previous" "$dir/summary.json" > "$root/verified-launch.json"
python - "$root" "$now" <<'PY'
import json
from pathlib import Path
import sys
root,stamp=Path(sys.argv[1]),sys.argv[2]
read=lambda name:json.loads((root/name).read_text())
config=read("stage-config.json")
verified=read("verified-launch.json")
directory=config["directory"]
end={
    "status":"stage_completed_coverage_below_target",
    "run_id":config["id"],
    "started_at":config["started"],
    "recorded_at":stamp,
    "stage":"Named funded products and operating expenses, and expanded historical native replay",
    "last_successful_step":"Reverified earlier credited native IDs in the archived manifests and checked both coverage totals independently.",
    "failed_operation":None,
    "observed_error":None,
    "cause_status":"confirmed",
    "stop_reason":"Completed the defined batch and rebuilt the historical deduplication guard. Exact project coverage remains below 70%.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/legacy-credit-audit.json",directory+"/map-offer-evidence.json"],
    "resume":read("source-comparison.json")["remaining_strategy"],
    "needs_owner_action":False,
    "coverage_check":verified,
}
(root/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
config.update(label="crowdfunding original material and historical coverage repair", files=[
    "summary.json","report.md","method.json","replay-audit.json","material-checks.json",
    "original-product-audit.json","original-stock-pitch-audit.json","original-match-objectives-audit.json",
    "original-ulule-expense-audit.json","original-boomstarter-activity-audit.json","map-offer-evidence.json",
    "original-regional-context-decisions.json","quality-holds.json","source-comparison.json","legacy-credit-audit.json",
    "legacy-credited-native.json.gz","end-of-stage.json","verified-launch.json","post-v7-evidence-index.json",
    "adjudicate_named_products.py","adjudicate_stocked_device_pitch.py","adjudicate_original_expense_units.py",
    "adjudicate_boomstarter_operating_budget.py","adjudicate_original_match_objectives.py",
    "boomstarter_commitments.py","adjudicate_retained_creator_stories.py","inventory_retained_creator_stories.py",
    "replay_expanded_legacy_credit.py","package_current_evidence.py","finish_current_stage.sh","reconcile.py","reconcile_pending.py",
    "prepare_checkpoint.py","render_report.py","update_scoped.py","verify_iteration.py"
])
for p in config["files"]:
    assert (root/p).stat().st_size>0,p
(root/"finish-config.json").write_text(json.dumps(config,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
