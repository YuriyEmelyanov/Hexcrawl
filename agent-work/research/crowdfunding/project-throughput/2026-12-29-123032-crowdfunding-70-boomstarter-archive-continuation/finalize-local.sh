set -eu
d=batch117
python "$d/recover_successes.py"
python "$d/population_reconcile.py"
python "$d/adjudicate_archive.py"
python "$d/check_aliases.py" "$d" batch77/source > "$d/new-alias-candidates.tsv"
python -c 'import json; import sys; from pathlib import Path; p=Path(sys.argv[1]); (p/"population-candidate-ids.json").write_text(json.dumps([json.loads(l)["native_id"] for l in (p/"new-population.ndjson").open()]))' "$d"
python "$d/check_aliases.py" "$d" batch77/source --ids population-candidate-ids.json > "$d/population-alias-candidates.tsv"
python "$d/filter_aliases.py"
python "$d/adjudicate_archive.py"
python "$d/package_and_verify.py"
