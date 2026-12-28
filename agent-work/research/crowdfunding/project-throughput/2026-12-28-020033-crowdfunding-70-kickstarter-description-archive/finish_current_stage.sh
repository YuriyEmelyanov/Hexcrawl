#!/usr/bin/env bash
set -euo pipefail

root=batch70/next53
cfg="$root/stage-config.json"
stage=$(jq -er .directory "$cfg")
previous=$(jq -er .previous "$cfg")
base=$(jq -er .base "$cfg")
started=$(jq -er .started "$cfg")
initial=agent-work/research/crowdfunding/project-throughput/2026-12-28-004828-crowdfunding-70-kickstarter-wayback/summary.json
now=$(date -u +%FT%TZ)
python "$root/find_regional_candidates.py" "$root"
python "$root/review_regional.py" "$root"
bash "$root/finalize-stage.sh" "$root" "$previous" "$initial" "$stage" "$base" "$started" "$now"
python "$root/verify_source_bundle.py" "$root" > "$root/source-bundle-audit.json"
python "$root/describe_throughput.py" "$root" "$now" batch70/next52 > "$root/source-throughput-comparison.json"
jq -s '.[0]+.[1]' "$root/finish-config-template.json" "$cfg" > "$root/finish-config.json"
for optional in population-update.json stocked-offer-input.json; do
    if [[ -f "$root/$optional" ]]; then
        jq --arg file "$optional" '.files += [$file]' "$root/finish-config.json" > "$root/finish-config.updated.json"
        mv "$root/finish-config.updated.json" "$root/finish-config.json"
    fi
done
cat "$root/verified-launch.json"
