#!/usr/bin/env bash
set -euo pipefail

folder="$(dirname -- "${BASH_SOURCE[0]}")"
config="$folder/stage-config.json"
began="$(jq -er .started "$config")"
deadline="$(date -u -d "$began + 52 minutes" +%s)"
selected="$(jq -er .selected "$folder/selection-audit.json")"
blocked_intervals=0
start="${1:-0}"
while (( $(date -u +%s) + 60 < deadline && start < selected )); do
    remaining=$((deadline - $(date -u +%s)))
    limit=$(( (remaining - 30) * 4 ))
    if (( limit > 2200 )); then limit=2200; fi
    stop=$((start + limit))
    if (( stop > selected )); then stop="$selected"; fi
    python "$folder/recover_bulk_captures.py" retrieve --local "$folder" --start "$start" --stop "$stop" --workers 20 --deadline "$deadline"
    report="$folder/$(printf "original-warcs-%05d-%05d-transport.json" "$start" "$stop")"
    next="$(jq -er .end_position_exclusive "$report")"
    if (( next <= start )); then break; fi
    start="$next"
    if jq -e 'all(.waves[]; .attempted == .forbidden)' "$report" >/dev/null; then
        ((blocked_intervals += 1))
    else
        blocked_intervals=0
    fi
    if ((blocked_intervals >= 2)); then break; fi
    if jq -e '.waves[-1] | .attempted == .forbidden' "$report" >/dev/null; then sleep 50; fi
done
