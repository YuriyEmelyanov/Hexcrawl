#!/usr/bin/env bash
set -euo pipefail

folder="$(dirname -- "${BASH_SOURCE[0]}")"
config="$folder/stage-config.json"
began="$(jq -er .started "$config")"
deadline="$(date -u -d "$began + 52 minutes" +%s)"
selected="$(jq -er .selected "$folder/selection-audit.json")"
blocked_intervals=0
while (( $(date -u +%s) + 35 < deadline )); do
    latest="$(find "$folder" -maxdepth 1 -name 'original-warcs-*-transport.json' | sort | tail -1)"
    start="$(jq -er .end_position_exclusive "$latest")"
    if ((start >= selected)); then
        break
    fi
    if jq -e 'all(.waves[]; .attempted == .forbidden)' "$latest" >/dev/null; then
        ((blocked_intervals += 1))
    else
        blocked_intervals=0
    fi
    if ((blocked_intervals >= 2)); then
        break
    fi
    if jq -e '.waves[-1] | .attempted == .forbidden' "$latest" >/dev/null; then
        sleep 50
    fi
    remaining_seconds=$((deadline - $(date -u +%s)))
    if (( remaining_seconds < 45 )); then
        break
    fi
    stop=$((start + remaining_seconds * 4))
    if (( stop > selected )); then
        stop="$selected"
    fi
    python "$folder/recover_bulk_captures.py" retrieve --local "$folder" --start "$start" --stop "$stop" --workers 20
done
