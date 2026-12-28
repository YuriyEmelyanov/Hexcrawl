#!/usr/bin/env bash
set -euo pipefail

root=batch70/next53
cfg="$root/stage-config.json"
previous=$(jq -er .previous "$cfg")
python "$root/kickstarter_wayback.py" retrieve "$root/archive-queue.ndjson" "$root/retrieved-results.ndjson" --stock "$root/route-stock.ndjson" --workers 42 --stop-at 2026-12-28T02:23:20Z
