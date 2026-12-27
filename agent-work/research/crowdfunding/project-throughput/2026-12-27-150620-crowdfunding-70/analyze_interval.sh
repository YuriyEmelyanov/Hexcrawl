#!/usr/bin/env bash
set -euo pipefail

source_dir=$1
output_dir=$2
repository=$3
prior_checkpoint=$4

python "$source_dir/freeze_source_interval.py" "$source_dir/ulule-expanded-source.ndjson" \
    "$output_dir/full-source.ndjson" 1001

python "$source_dir/review_ulule_details.py" "$output_dir/full-source.ndjson" \
    "$output_dir/ulule-funded-offer-decisions.ndjson" "$output_dir/offer-qa.json" &
offer_pid=$!
python "$source_dir/ulule_explicit_funding.py" "$output_dir/full-source.ndjson" \
    "$output_dir/ulule-funding-purpose-decisions.ndjson" "$output_dir/purpose-qa.json" &
purpose_pid=$!
python "$source_dir/ulule_campaign_context.py" "$output_dir/full-source.ndjson" \
    "$output_dir/ulule-campaign-context-decisions.ndjson" "$output_dir/context-qa.json" &
context_pid=$!
python "$source_dir/regional_scan.py" "$output_dir/full-source.ndjson" \
    "$output_dir/regional-cases.json" &
regional_pid=$!
python "$source_dir/apply_manual_cases.py" "$output_dir"
python "$source_dir/validate_interval.py" "$output_dir/full-source.ndjson" \
    "$source_dir/expanded/ulule-held-queue.ndjson" "$output_dir/request-identity-proof.json"

wait "$offer_pid"
wait "$purpose_pid"
wait "$context_pid"
wait "$regional_pid"

python "$source_dir/reconcile_pending.py" "$repository" "$prior_checkpoint" \
    "$output_dir/ulule-regional-source-decisions.ndjson" \
    "$output_dir/ulule-manual-source-decisions.ndjson" \
    "$output_dir/ulule-funded-offer-decisions.ndjson" \
    "$output_dir/ulule-funding-purpose-decisions.ndjson" \
    "$output_dir/ulule-campaign-context-decisions.ndjson" > "$output_dir/replay-audit.json"

python "$source_dir/compact_verdicts.py" "$output_dir"
python "$source_dir/cursor_interval.py" "$output_dir" 1001 8843 \
    "$source_dir/frozen-1/retrieval-summary.json"
python "$source_dir/interval_coverage.py" "$output_dir"
