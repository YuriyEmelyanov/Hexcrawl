"""Promote archive rows with new corroboration from public original-product evidence."""
import json
from pathlib import Path

folder = Path(__file__).parent
holds_ref = folder / "kickstarter-later-holds.ndjson"
notes = {proof["native_id"]: proof for proof in json.loads((folder/"material-checks.json").read_text())
         if proof["platform"] == "Kickstarter" and proof["disposition"].startswith("excluded_")}
sample = [json.loads(line) for line in holds_ref.open()]
kept = []
with (folder/"kickstarter-later-decisions.ndjson").open("a") as out:
    for row in sample:
        proof = notes.get(row["native_id"])
        if proof is not None:
            row.update(status=proof["disposition"], rule=proof["reason"], sources=proof["sources"],
                       gross_campaign_sponsorships=proof["gross_campaign_sponsorships"])
            row.pop("reason", None)
            print(json.dumps(row,ensure_ascii=False),file=out)
        else:
            kept.append(row)
holds_ref.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in kept))
