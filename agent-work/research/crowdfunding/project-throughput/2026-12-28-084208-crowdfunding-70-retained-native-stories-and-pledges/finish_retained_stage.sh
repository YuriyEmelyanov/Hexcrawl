#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
stage="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-075854-crowdfunding-70-kickstarter-original-story-recovery/summary.json"

python "$root/adjudicate_closed_round_rules.py" "$root"
python "$root/package_retained_offers.py" "$root"
python "$root/reconcile_pending.py" batch70/repo "$previous" \
    "$root/kickstarter-stocked-products-decisions.ndjson" \
    "$root/retained-closed-round-decisions.ndjson" \
    "$root/retained-regional-decisions.ndjson" \
    "$root/ulule-original-budget-items-decisions.ndjson" > "$root/replay-audit.json"
now="$(date -u +%FT%TZ)"
python "$root/prepare_checkpoint.py" "$root" "batch70/repo/$previous" "$base" "$id" "$started" "$now" 524373
python "$root/render_report.py" "$root" "batch70/repo/$launch_previous"
mkdir -p "batch70/repo/$stage"
cp "$root/summary.json" "$root/"*.ndjson.gz "batch70/repo/$stage/"
python "$root/verify_iteration.py" batch70/repo "$launch_previous" "$stage/summary.json" > "$root/verified-launch.json"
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
    "stage":"Retained native campaign original descriptions, original reward tiers and regional campaign attribution",
    "last_successful_step":"Native-ledger replay and unique campaign coverage independently verified.",
    "failed_operation":None,
    "observed_error":None,
    "cause_status":"confirmed",
    "stop_reason":"Completed the defined batch. Current known-coverage shortfall is confirmed by integer threshold comparison.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/retained-original-cursor.json",directory+"/regional-review.json"],
    "resume":read("retained-original-cursor.json")["next"],
    "needs_owner_action":False,
    "coverage_check":verified,
}
(root/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
config.update(label="crowdfunding retained native campaign offers", files=[
    "summary.json","report.md","method.json","replay-audit.json","inputs.json","material-checks.json",
    "retained-creator-inventory-audit.json","retained-offer-screen-audit.json","retained-format-adjudication.json",
    "regional-offer-decisions.json","regional-review.json","retained-closed-round-audit.json",
    "ulule-operating-evidence-audit.json","retained-original-cursor.json","retained-original-residual.tsv.gz",
    "end-of-stage.json","verified-launch.json","post-v7-evidence-index.json",
    "inventory_retained_creator_stories.py","adjudicate_retained_creator_stories.py","adjudicate_closed_round_rules.py",
    "adjudicate_ulule_operations.py","package_retained_offers.py","finish_retained_stage.sh","reconcile.py","reconcile_pending.py",
    "prepare_checkpoint.py","render_report.py","update_scoped.py","verify_iteration.py"
])
for p in config["files"]:
    assert (root/p).stat().st_size>0,p
(root/"finish-config.json").write_text(json.dumps(config,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
