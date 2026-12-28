#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
cfg="$root/stage-config.json"
dir=$(jq -er .directory "$cfg")
previous=$(jq -er .previous "$cfg")
base=$(jq -er .base "$cfg")
started=$(jq -er .started "$cfg")
now=$(date -u +%FT%TZ)
repo="batch70/repo"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-060936-crowdfunding-70-kickstarter-original-native-index/summary.json"

python "$root/screen_primary_use.py" "$root" "$previous"
python "$root/reconcile_pending.py" "$repo" "$previous" "$root/ulule-original-budget-items-decisions.ndjson" \
    "$root/boomstarter-concrete-offer-decisions.ndjson" > "$root/replay-audit.json"
python "$root/pack_retained.py" "$root" "$now"
python "$root/prepare_checkpoint.py" "$root" "$repo/$previous" "$base" "${dir##*/}" "$started" "$now" 523761
python "$root/render_report.py" "$root" "$repo/$launch_previous"
mkdir -p "$repo/$dir"
cp "$root/summary.json" "$root/"*decisions-*.ndjson.gz "$repo/$dir/"
python "$root/verify_iteration.py" "$repo" "$launch_previous" "$dir/summary.json" > "$root/verified-launch.json"
jq -s '.[0]+.[1]' "$root/finish-config-template.json" "$cfg" > "$root/finish-config.json"
jq --argjson refs "$(jq '.pending_decisions_refs' "$root/retained-source-cursor.json")" \
    '.files += ($refs|map(split("/")[-1]))' "$root/finish-config.json" > "$root/finish-config.updated.json"
mv "$root/finish-config.updated.json" "$root/finish-config.json"
cat "$root/verified-launch.json"
