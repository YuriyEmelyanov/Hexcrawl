#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
cfg="$root/stage-config.json"
stage=$(jq -er .directory "$cfg")
previous=$(jq -er .previous "$cfg")
base=$(jq -er .base "$cfg")
started=$(jq -er .started "$cfg")
now=$(date -u +%FT%TZ)
python "$root/describe_archive_layout.py" "$root"
python "$root/screen_archived_reward_products.py" "$root"
python "$root/find_regional_candidates.py" "$root"
python "$root/review_regional.py" "$root"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-045333-crowdfunding-70-kickstarter-original-descriptions/summary.json"
bash "$root/finalize-stage.sh" "$root" "$previous" "$launch_previous" "$stage" "$base" "$started" "$now"
python "$root/verify_source_bundle.py" "$root" > "$root/source-bundle-audit.json"
jq -s '.[0]+.[1]' "$root/finish-config-template.json" "$cfg" > "$root/finish-config.json"
for optional in population-update.json stocked-offer-input.json original-description-reconstruction.json next-source-comparison.json; do
    if [[ -f "$root/$optional" ]]; then
        jq --arg file "$optional" '.files += [$file]' "$root/finish-config.json" > "$root/finish-config.updated.json"
        mv "$root/finish-config.updated.json" "$root/finish-config.json"
    fi
done
cat "$root/verified-launch.json"
