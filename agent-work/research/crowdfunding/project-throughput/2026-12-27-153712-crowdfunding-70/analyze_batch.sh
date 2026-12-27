#!/usr/bin/env bash
set -euo pipefail

src=$1
output_dir=$2
repository=$3
prior_checkpoint=$4
older_source=$5
older_decisions=$6
here=$(dirname "$0")

cat "$output_dir/full-source.ndjson" "$output_dir/retry-source.ndjson" > "$output_dir/analysis-source.ndjson"
python "$src/review_ulule_details.py" "$output_dir/analysis-source.ndjson" "$output_dir/ulule-funded-offer-decisions.ndjson" "$output_dir/offer-qa.json" &
offer_pid=$!
python "$src/ulule_explicit_funding.py" "$output_dir/analysis-source.ndjson" "$output_dir/ulule-funding-purpose-decisions.ndjson" "$output_dir/purpose-qa.json" &
purpose_pid=$!
python "$src/ulule_campaign_context.py" "$output_dir/analysis-source.ndjson" "$output_dir/ulule-campaign-context-decisions.ndjson" "$output_dir/context-qa.json" &
context_pid=$!
python "$src/regional_scan.py" "$output_dir/analysis-source.ndjson" "$output_dir/regional-cases.json" &
regional_pid=$!
python "$src/validate_interval.py" "$output_dir/full-source.ndjson" "$output_dir/queue.ndjson" "$output_dir/request-identity-proof.json"
python "$src/validate_interval.py" "$output_dir/retry-source.ndjson" "$output_dir/retry-queue.ndjson" "$output_dir/retry-identity-proof.json"

wait "$offer_pid"
wait "$purpose_pid"
wait "$context_pid"
wait "$regional_pid"

python "$here/manual_scope.py" "$output_dir" "$output_dir/material-checks.json"
PYTHONPATH="$src" python "$here/funded_work.py" "$older_source" "$output_dir/ulule-older-funded-production-decisions.ndjson" "$output_dir/funded-work-qa.json" "$older_decisions"/*decisions.ndjson
PYTHONPATH="$src" python "$here/funded_work.py" "$output_dir/analysis-source.ndjson" "$output_dir/ulule-explicit-funded-production-decisions.ndjson" "$output_dir/funded-production-qa.json" "$output_dir/ulule-funded-offer-decisions.ndjson" "$output_dir/ulule-funding-purpose-decisions.ndjson" "$output_dir/ulule-campaign-context-decisions.ndjson"

python "$src/reconcile_pending.py" "$repository" "$prior_checkpoint" "$output_dir/ulule-verified-tabletop-scope-decisions.ndjson" "$output_dir/ulule-funded-offer-decisions.ndjson" "$output_dir/ulule-funding-purpose-decisions.ndjson" "$output_dir/ulule-campaign-context-decisions.ndjson" "$output_dir/ulule-explicit-funded-production-decisions.ndjson" "$output_dir/ulule-older-funded-production-decisions.ndjson" > "$output_dir/replay-audit.json"

python "$src/compact_verdicts.py" "$output_dir"
python "$src/cursor_interval.py" "$output_dir" 5041 8843 "$older_decisions/retrieval-summary.json"
python "$src/interval_coverage.py" "$output_dir"
