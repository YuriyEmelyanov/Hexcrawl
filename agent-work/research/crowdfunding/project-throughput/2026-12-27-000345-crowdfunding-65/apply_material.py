"""Promote archive rows with new corroboration from public original-product evidence."""
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
repo = Path(sys.argv[1])
prior_hold_path = next(p for p in repo.glob("agent-work/research/crowdfunding/project-throughput/*/ulule-holds-*.ndjson") if '"native_id": 99634,' in p.read_text())
holds_ref = folder / "ulule-holds.ndjson"
notes = {proof["native_id"]: proof for proof in json.loads((folder/"material-checks.json").read_text())
         if proof["disposition"].startswith("excluded_")}
sample = [json.loads(line) for line in holds_ref.open()]
old_rows = [json.loads(line) for line in prior_hold_path.open()]
reopened = next(row for row in old_rows if row["native_id"] == 99634)
reopened["prior_hold_ref"] = str(prior_hold_path.relative_to(repo))
kept = []
with (folder/"ulule-decisions.ndjson").open("a") as out:
    for row in [*sample, reopened]:
        proof = notes.get(row["native_id"])
        if proof is not None:
            row.update(status=proof["disposition"], rule=proof["reason"], sources=proof["sources"])
            row.pop("reason", None)
            print(json.dumps(row,ensure_ascii=False),file=out)
        else:
            kept.append(row)
holds_ref.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in kept))
