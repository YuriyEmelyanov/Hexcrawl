"""Publishable reproducible witness selection with a manual check against ambiguous excerpts."""
import json
from pathlib import Path
import sys

folder, original = map(Path, sys.argv[1:])
def emit(path, rows):
    path.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))

def read(path):
    return [json.loads(line) for line in path.open()]

holds = json.loads((folder/"manual-holds.json").read_text())
for source, target in [
    ("original-direct-clause-decisions.ndjson", "direct-creator-clauses-decisions.ndjson"),
    ("operation/original-direct-clause-decisions.ndjson", "specific-operation-decisions.ndjson"),
    ("executable-review-provisional.ndjson", "standalone-executable-decisions.ndjson"),
]:
    rows = read(folder/source)
    emit(folder/target, (r for r in rows if str(r["native_id"]) not in holds))

defined = json.loads((folder/"candidate-decisions.json").read_text())
fields = ("platform","native_id","title","launch_utc","canonical_url","archive_url","capture",
          "source_sha256","native_id_and_date_witness","retained_local_row","prior_source_checkpoint")
evidence = []
for r in map(json.loads, original.open()):
    if str(r["native_id"]) not in defined:
        continue
    proof = defined[str(r["native_id"])]
    evidence.append(dict({k:r.get(k) for k in fields}, **proof, rule="adjudicated_original_regional_offer"))
assert len(evidence) == len(defined)
emit(folder/"regional-offer-decisions.ndjson", (r for r in evidence if r["verdict"]=="excluded"))
(folder/"map-offer-evidence.json").write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+"\n")
