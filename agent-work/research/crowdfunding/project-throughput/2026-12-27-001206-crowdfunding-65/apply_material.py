"""Promote archive rows with new corroboration from public original-product evidence."""
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
repo = Path(sys.argv[1])
prior_hold_ref = "agent-work/research/crowdfunding/project-throughput/2026-12-27-000345-crowdfunding-65/ulule-holds-190.ndjson"
holds_ref = folder / "ulule-holds.ndjson"
proofs = {proof["native_id"]: proof for proof in json.loads((folder/"material-checks.json").read_text())
          if proof["disposition"].startswith("excluded_")}
sample = [json.loads(line) for line in holds_ref.open()]
for line in (repo/prior_hold_ref).open():
    row = json.loads(line)
    if row["native_id"] == 34837:
        row["prior_hold_ref"] = prior_hold_ref
        sample.append(row)
kept = []
with (folder/"ulule-decisions.ndjson").open("a") as out:
    for row in sample:
        proof = proofs.get(row["native_id"])
        if proof is not None:
            row.update(status=proof["disposition"], rule=proof["reason"], sources=proof["sources"])
            row.pop("reason", None)
            print(json.dumps(row,ensure_ascii=False),file=out)
        else:
            kept.append(row)
holds_ref.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in kept))
