#!/bin/bash
set -euo pipefail
batch_dir="$(dirname "$0")"
cp "$batch_dir/captures.ndjson" "$batch_dir/captures-snapshot.ndjson"
python "$batch_dir/screen.py"
python "$batch_dir/finalize.py"
python "$batch_dir/verify_final.py"
