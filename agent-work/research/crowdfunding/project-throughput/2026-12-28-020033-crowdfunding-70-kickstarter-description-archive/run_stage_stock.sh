#!/usr/bin/env bash
set -euo pipefail

root=batch70/next53
cfg="$root/stage-config.json"
previous=$(jq -er .previous "$cfg")
python "$root/screen_fixed_physical.py" batch70/repo "$root" "$previous" batch70/next28/guarded-input.ndjson
