#!/usr/bin/env bash
set -euo pipefail

stage_dir="$1"
previous="$2"
launch_previous="$3"
destination="$4"
sha="$5"
started="$6"
now="$7"
repo="batch70/repo"

python "$stage_dir/screen_boomstarter_native.py" "$stage_dir" "$stage_dir/frozen-results.ndjson" > "$stage_dir/screen-audit.json"
python "$stage_dir/finalize_boomstarter_native.py" "$stage_dir"
python "$stage_dir/reconcile_pending.py" "$repo" "$previous" "$stage_dir/boomstarter-native-decisions.ndjson" > "$stage_dir/replay-audit.json"
python "$stage_dir/pack_boomstarter_batch.py" "$stage_dir" "$destination" "$repo/$previous" "$started" "$now"
python "$stage_dir/prepare_checkpoint.py" "$stage_dir" "$repo/$previous" "$sha" "${destination##*/}" "$started" "$now" 520900
python "$stage_dir/render_report.py" "$stage_dir" "$repo/$launch_previous"
mkdir -p "$repo/$destination"
cp "$stage_dir/summary.json" "$stage_dir/"boomstarter-native-decisions-*.ndjson.gz "$repo/$destination/"
python "$stage_dir/verify_iteration.py" "$repo" "$launch_previous" "$destination/summary.json" > "$stage_dir/verified-launch.json"
