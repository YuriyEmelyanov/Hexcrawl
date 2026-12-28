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

python "$stage_dir/adjudicate_wayback.py" "$repo" "$stage_dir" "$previous"
decisions=("$stage_dir/kickstarter-wayback-decisions.ndjson")
decisions+=("$stage_dir/kickstarter-primary-confirmed-decisions.ndjson")
if [[ -f "$stage_dir/kickstarter-scoped-production-decisions.ndjson" ]]; then
    decisions+=("$stage_dir/kickstarter-scoped-production-decisions.ndjson")
fi
if [[ -f "$stage_dir/boomstarter-concrete-offer-decisions.ndjson" ]]; then
    decisions+=("$stage_dir/boomstarter-concrete-offer-decisions.ndjson")
fi
if [[ -f "$stage_dir/kickstarter-fixed-physical-decisions.ndjson" ]]; then
    decisions+=("$stage_dir/kickstarter-fixed-physical-decisions.ndjson")
fi
if [[ -f "$stage_dir/ulule-original-budget-items-decisions.ndjson" ]]; then
    decisions+=("$stage_dir/ulule-original-budget-items-decisions.ndjson")
fi
if [[ -f "$stage_dir/kickstarter-stocked-products-decisions.ndjson" ]]; then
    decisions+=("$stage_dir/kickstarter-stocked-products-decisions.ndjson")
fi
python "$stage_dir/reconcile_pending.py" "$repo" "$previous" "${decisions[@]}" > "$stage_dir/replay-audit.json"
python "$stage_dir/package_wayback.py" "$stage_dir" "$destination" "$previous" "$started" "$now"
python "$stage_dir/prepare_checkpoint.py" "$stage_dir" "$repo/$previous" "$sha" "${destination##*/}" "$started" "$now" 524283
python "$stage_dir/render_report.py" "$stage_dir" "$repo/$launch_previous"
mkdir -p "$repo/$destination"
cp "$stage_dir/summary.json" "$repo/$destination/"
for ledger in "$stage_dir"/kickstarter-*-decisions-*.ndjson.gz; do
    test ! -f "$ledger" || cp "$ledger" "$repo/$destination/"
done
for supplemental in "$stage_dir"/boomstarter-*-decisions-*.ndjson.gz "$stage_dir"/ulule-*-decisions-*.ndjson.gz; do
    test ! -f "$supplemental" || cp "$supplemental" "$repo/$destination/"
done
for supplemental in "$stage_dir"/population-novel-*.ndjson.gz; do
    test ! -f "$supplemental" || cp "$supplemental" "$repo/$destination/"
done
python "$stage_dir/verify_iteration.py" "$repo" "$launch_previous" "$destination/summary.json" > "$stage_dir/verified-launch.json"
