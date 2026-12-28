#!/usr/bin/env bash
set -euo pipefail

stage_dir="$1"
previous="$2"
launch_previous="$3"
destination="$4"
sha="$5"
started="$6"
now="$7"
next_count="$8"
repo="batch70/repo"

python "$stage_dir/reconcile_pending.py" "$repo" "$previous" "$stage_dir/boomstarter-native-decisions.ndjson" > "$stage_dir/replay-audit.json"
python "$stage_dir/prepare_stage.py" "$stage_dir" "$destination" "$previous" "$started" "$now" "$next_count"
python "$stage_dir/prepare_checkpoint.py" "$stage_dir" "$repo/$previous" "$sha" "${destination##*/}" "$started" "$now" 521743
python "$stage_dir/render_report.py" "$stage_dir" "$repo/$launch_previous"
mkdir -p "$repo/$destination"
cp "$stage_dir/summary.json" "$stage_dir/"boomstarter-native-decisions-*.ndjson.gz "$repo/$destination/"
python "$stage_dir/verify_iteration.py" "$repo" "$launch_previous" "$destination/summary.json" > "$stage_dir/verified-launch.json"
