#!/usr/bin/env bash
set -euo pipefail

stage="$1"
previous="$2"
launch_previous="$3"
sha="$4"
started="$5"
now="$6"
stage_dir="batch70/next45"
repo="batch70/repo"

python "$stage_dir/final_startmen_decisions.py" "$stage_dir"
decisions=("$stage_dir/"*-startmen-decisions.ndjson)
python "$stage_dir/reconcile_pending.py" "$repo" "$previous/summary.json" "${decisions[@]}" > "$stage_dir/replay-audit.json"
python "$stage_dir/preserve_archive_batch.py" "$stage_dir" "$stage"
python "$stage_dir/compose_startmen.py" "$stage_dir" "$stage" "$previous/summary.json" "$started" "$now"
python "$stage_dir/prepare_checkpoint.py" "$stage_dir" "$repo/$previous/summary.json" "$sha" "${stage##*/}" "$started" "$now" 519543
python "$stage_dir/render_report.py" "$stage_dir" "$repo/$previous/summary.json"
mkdir -p "$repo/$stage"
cp "$stage_dir/summary.json" "$stage_dir/"*-startmen-decisions-*.ndjson.gz "$repo/$stage/"
python "$stage_dir/verify_iteration.py" "$repo" "$launch_previous" "$stage/summary.json" > "$stage_dir/verified-launch.json"
