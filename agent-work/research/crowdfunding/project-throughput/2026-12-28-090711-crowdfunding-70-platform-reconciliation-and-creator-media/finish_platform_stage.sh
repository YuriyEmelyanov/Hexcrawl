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

python "$root/adjudicate_selected_context.py" "$root" batch70/next69/retained-creator-unreviewed.ndjson batch70/repo "$previous"
python "$root/finalize_platform_evidence.py" "$root"
python "$root/reconcile_pending.py" batch70/repo "$previous" "$root/original-linear-media-decisions.ndjson" "$root/selected-original-context-decisions.ndjson" > "$root/replay-audit.json"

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
    "stage":"Public original creator media and other-platform historical campaign identities",
    "last_successful_step":"All current launch corrections were independently replayed from both original and duplicate ledger rows.",
    "failed_operation":None,
    "observed_error":None,
    "cause_status":"confirmed",
    "stop_reason":"Completed the defined batch and released the reconciled coverage across the project. Exact threshold has not yet been reached.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/legacy-credit-audit.json",directory+"/original-linear-media-audit.json"],
    "resume":read("material-checks.json")["next"],
    "needs_owner_action":False,
    "coverage_check":verified,
}
(root/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
config.update(label="crowdfunding Gamefound credit and fixed creator media", files=[
    "summary.json","report.md","method.json","replay-audit.json","material-checks.json",
    "original-linear-media-audit.json","manual-format-holds.json","legacy-credit-audit.json",
    "selected-original-context-evidence.json","selected-original-context.json",
    "legacy-other-credited-native.json.gz","end-of-stage.json","verified-launch.json","post-v7-evidence-index.json",
    "adjudicate_linear_creator_media.py","adjudicate_retained_creator_stories.py","adjudicate_selected_context.py",
    "replay_expanded_legacy_credit.py","finalize_platform_evidence.py","finish_platform_stage.sh","reconcile.py","reconcile_pending.py",
    "prepare_checkpoint.py","render_report.py","update_scoped.py","verify_iteration.py"
])
for p in config["files"]:
    assert (root/p).stat().st_size>0,p
(root/"finish-config.json").write_text(json.dumps(config,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
