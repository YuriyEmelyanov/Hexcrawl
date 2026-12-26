"""Preserve creator-evidence verdicts after review of candidate descriptions."""
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
sample = Path(sys.argv[1])
audit = json.loads((folder/"ks-audit.json").read_text())
holds = frozenset(audit["holds"])
with sample.open() as records, (folder/"kickstarter-decisions.ndjson").open("w") as accepted, (folder/"kickstarter-holds.ndjson").open("w") as held:
    for position, line in enumerate(records, 1):
        row = json.loads(line)
        if position in holds:
            row.update(status="withheld", reason="Scope, medium, prior edition or repeat campaign not disambiguated sufficiently.")
            output = held
        else:
            row.update(status="excluded_explicit_non_target_offer")
            if clarification := audit["clarifications"].get(str(position)):
                row["reviewed_offer"] = clarification
            output = accepted
        row.pop("profile_name")
        if row["evidence_field"] != "profile_blurb":
            row.pop("profile_blurb")
        print(json.dumps(row,ensure_ascii=False),file=output)
