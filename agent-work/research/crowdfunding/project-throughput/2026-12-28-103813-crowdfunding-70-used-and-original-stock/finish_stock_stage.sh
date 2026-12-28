#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
dir="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="$previous"

python "$root/review_decisions.py" "$root"
cp "$root/utility/original-direct-clause-audit.json" "$root/kickstarter-process-raw-audit.json"
cp "$root/variants/original-direct-clause-audit.json" "$root/kickstarter-stocked-variants-audit.json"
cp "$root/paid/executable-review-audit.json" "$root/kickstarter-original-reward-audit.json"
cp "$root/boom-next/original-boomstarter-creator-audit.json" "$root/boomstarter-formats-audit.json"
python "$root/reconcile_pending.py" batch70/repo "$previous" "$root/boomstarter-actual-offer-decisions.ndjson" "$root/kickstarter-purpose-decisions.ndjson" "$root/kickstarter-paid-output-decisions.ndjson" > "$root/replay-audit.json"

now="$(date -u +%FT%TZ)"
python "$root/prepare_checkpoint.py" "$root" "batch70/repo/$previous" "$base" "$id" "$started" "$now" 524528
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
    "stage":"Previously open Kickstarter and Boomstarter practical offers",
    "last_successful_step":"Replayed archived author offer decisions against exact credited native records.",
    "failed_operation":None,
    "observed_error":None,
    "cause_status":"confirmed",
    "stop_reason":"Completed the defined batch and reconciled the coverage across the project. Exact threshold has not yet been reached.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/original-boomstarter-creator-audit.json",directory+"/scope-quality-audit.json"],
    "resume":read("material-checks.json")["next"],
    "needs_owner_action":False,
    "coverage_check":verified,
}
(root/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
config.update(label="crowdfunding full retained stock and resolved output offers", files=[
 "summary.json","report.md","method.json","replay-audit.json","material-checks.json","end-of-stage.json",
 "verified-launch.json","post-v7-evidence-index.json","original-boomstarter-creator-audit.json",
 "original-direct-clause-audit.json","kickstarter-process-raw-audit.json","kickstarter-stocked-variants-audit.json",
 "kickstarter-original-reward-audit.json","boomstarter-formats-audit.json","scope-quality-audit.json",
 "manual-boom-holds.json","manual-holds.json","review_decisions.py","format_evidence.py","named_media.py",
 "reward_consistency.py","boomstarter_primary_output.py","boomstarter_scoped_subjects.py",
 "direct_offer_clauses.py","standalone_executable.py","boomstarter_creator_budget.py","boomstarter_commitments.py",
 "scope_products.py","inventory_retained_creator_stories.py","adjudicate_retained_creator_stories.py",
 "finish_stock_stage.sh","reconcile.py","reconcile_pending.py","prepare_checkpoint.py","render_report.py",
 "update_scoped.py","verify_iteration.py"
])
for p in config["files"]:
    assert (root/p).stat().st_size>0,p
(root/"finish-config.json").write_text(json.dumps(config,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
