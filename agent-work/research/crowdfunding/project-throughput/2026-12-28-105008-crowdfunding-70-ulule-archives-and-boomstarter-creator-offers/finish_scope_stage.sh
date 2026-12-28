#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
dir="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-095736-regional-rules-and-service-offers/summary.json"

python "$root/finalize_sources.py" "$root" batch70/next69/retained-creator-unreviewed.ndjson
python "$root/reconcile_pending.py" batch70/repo "$previous" "$root/boomstarter-original-deliverable-decisions.ndjson" "$root/ulule-original-deliverable-decisions.ndjson" "$root/regional-native-decisions.ndjson" > "$root/replay-audit.json"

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
    "stage":"Original platform offers and published Folio scope",
    "last_successful_step":"Replayed archived author offer decisions against exact credited native records.",
    "failed_operation":"Common Crawl index, bounded read-only requests (public-index-probe.json)",
    "observed_error":"The read operation timed out",
    "cause_status":"confirmed",
    "stop_reason":"Completed the defined batch and reconciled the coverage across the project. Exact threshold has not yet been reached.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/original-boomstarter-creator-audit.json",directory+"/map-offer-evidence.json"],
    "resume":read("material-checks.json")["next"],
    "needs_owner_action":False,
    "coverage_check":verified,
}
(root/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
config.update(label="crowdfunding original platform offers and verified Folio scope", files=[
 "summary.json","report.md","method.json","replay-audit.json","material-checks.json","end-of-stage.json",
 "verified-launch.json","post-v7-evidence-index.json","original-boomstarter-creator-audit.json",
 "original-ulule-production-audit.json","ulule-primary-declarations-audit.json","map-offer-evidence.json",
 "scope-quality-audit.json","regional-review.json","manual-platform-holds.json","public-index-probe.json",
 "finalize_sources.py","common_index_probe.py","boomstarter_primary_drafts.py","boomstarter_primary_output.py",
 "boomstarter_creator_budget.py","boomstarter_commitments.py","ulule_defined_formats.py","ulule_creator_declarations.py",
 "ulule_production.py","finish_scope_stage.sh","reconcile.py","reconcile_pending.py",
 "prepare_checkpoint.py","render_report.py","update_scoped.py","verify_iteration.py"
])
for p in config["files"]:
    assert (root/p).stat().st_size>0,p
(root/"finish-config.json").write_text(json.dumps(config,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
