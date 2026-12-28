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

cp "$root/applied/original-direct-clause-audit.json" "$root/applied-operation-audit.json"
cp "$root/interactive/original-direct-clause-audit.json" "$root/device-scope-audit.json"
mv "$root/original-direct-clause-decisions.ndjson" "$root/variant-preliminary.ndjson"
python - "$root" <<'JOIN'
import json
from pathlib import Path
import sys
folder=Path(sys.argv[1])
seen=set()
with (folder/"original-direct-clause-decisions.ndjson").open("w") as out:
    for source in ("variant-preliminary.ndjson","applied/original-direct-clause-decisions.ndjson",
                   "interactive/original-direct-clause-decisions.ndjson"):
        with (folder/source).open() as stream:
            for line in stream:
                native=json.loads(line)["native_id"]
                if native in seen:
                    continue
                seen.add(native)
                out.write(line)
JOIN
python "$root/review_bounded_outputs.py" "$root" batch70/next28/guarded-input.ndjson batch70/restore/web-residual.ndjson batch70/last/joined-residual.ndjson "$root"/frames/*.ndjson
python "$root/reconcile_pending.py" batch70/repo "$previous" "$root/kickstarter-bounded-native-decisions.ndjson" "$root/sector-native-decisions.ndjson" > "$root/replay-audit.json"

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
    "stage":"Archived variants and sector grid publication",
    "last_successful_step":"Replayed archived author offer decisions against exact credited native records.",
    "failed_operation":None,
    "observed_error":None,
    "cause_status":"confirmed",
    "stop_reason":"Completed the defined batch and reconciled the coverage across the project. Exact threshold has not yet been reached.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/bounded-output-qa.json",directory+"/map-offer-evidence.json"],
    "resume":read("material-checks.json")["next"],
    "needs_owner_action":False,
    "coverage_check":verified,
}
(root/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
config.update(label="crowdfunding archived media variants and sector map", files=[
 "summary.json","report.md","method.json","replay-audit.json","material-checks.json","end-of-stage.json",
 "verified-launch.json","post-v7-evidence-index.json","original-direct-clause-audit.json",
 "bounded-output-qa.json","map-offer-evidence.json","variant-source-manifest.json","manual-holds.json",
 "applied-operation-audit.json","device-scope-audit.json","prepare_variant_frames.py",
 "bounded_outputs.py","primary_media_issues.py","applied_delivery.py","device_bound_games.py",
 "review_bounded_outputs.py","direct_offer_clauses.py","scope_products.py",
 "inventory_retained_creator_stories.py","finish_variant_stage.sh","reconcile.py","reconcile_pending.py",
 "prepare_checkpoint.py","render_report.py","update_scoped.py","verify_iteration.py"
])
for p in config["files"]:
    assert (root/p).stat().st_size>0,p
(root/"finish-config.json").write_text(json.dumps(config,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
