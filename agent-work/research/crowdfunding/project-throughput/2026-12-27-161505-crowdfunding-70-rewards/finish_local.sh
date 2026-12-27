#!/usr/bin/env bash
set -euo pipefail

output=$1
starting_summary=$2
baseline_sha=$3
run_id=$4
started=$5
recorded=$6
launch_count=$7
frozen_reference=$8
launch_start=$9

helpers=batch70/next9
parent=agent-work/research/crowdfunding/project-throughput
new="$parent/$run_id"
repo="batch70/repo/$parent"
prefix="$repo/2026-12-22"
first="$prefix-212007-crowdfunding-independent-text-resume"
extended="$prefix-222016-crowdfunding-campaign-archive"
export PYTHONPATH="$first:$extended:batch70/next8:batch70/next11"
python "$output/verify_historical_aliases.py" "$output/first-source.ndjson" batch70/next8/residual.ndjson "$output/full-source.ndjson"
python batch70/next11/review_warc.py "$output/full-source.ndjson" "$output"
python batch70/next11/scan_scope.py "$output/full-source.ndjson" "$output/regional-cases.json"
python "$output/supplement_delivery.py" "$output"
python "$helpers/reconcile_pending.py" batch70/repo "$starting_summary"     "$output/kickstarter-original-story-decisions.ndjson" "$output/kickstarter-original-delivery-decisions.ndjson"     > "$output/replay-audit.json"
python "$output/prepare_reward_stage.py" "$output" "$new" "$frozen_reference"
python "$helpers/prepare_checkpoint.py" "$output" "batch70/repo/$starting_summary" "$baseline_sha" "$run_id" "$started" "$recorded" "$launch_count"
python "$output/render_reward_notes.py" "$output" "$starting_summary"
python batch70/next10/render_report.py "$output" "batch70/repo/$launch_start"
mkdir -p "batch70/repo/$new"
cp "$output"/summary.json "$output"/*decisions-*.ndjson.gz "batch70/repo/$new/"
python "$helpers/verify_iteration.py" batch70/repo "$launch_start" "$new/summary.json" > "$output/verified-launch.json"
cp "$helpers"/{reconcile,verify_iteration,prepare_checkpoint,reconcile_pending}.py "$output/"
