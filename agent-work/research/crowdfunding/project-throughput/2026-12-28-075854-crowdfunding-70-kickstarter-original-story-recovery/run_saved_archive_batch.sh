#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
previous=$(jq -er .previous "$root/stage-config.json")
repo=batch70/repo
cp batch70/next66/legacy-archive-queue.ndjson "$root/prior-original-queue.ndjson"
python "$root/prepare_remaining_description_recovery.py" "$repo" "$previous" batch70/next66 "$root" \
    batch70/next59-final/source-attempts.ndjson batch70/next60-final/source-attempts.ndjson
python "$root/append_disjoint_recent_archives.py" "$repo" "$previous" "$root" batch70/next60-final \
    batch70/next61-final/source-attempts.ndjson batch70/next62/source-attempts.ndjson \
    batch70/next63/source-attempts.ndjson batch70/next65/source-attempts.ndjson batch70/next66/source-attempts.ndjson
python "$root/kickstarter_wayback.py" retrieve "$root/archive-queue.ndjson" "$root/retrieved-results.ndjson" \
    --stock "$root/route-stock.ndjson" --workers 48 --stop-at "$1" | tee "$root/retrieval.log"
bash "$root/finish_current_stage.sh" > "$root/final.log" 2>&1
cat "$root/verified-launch.json"
