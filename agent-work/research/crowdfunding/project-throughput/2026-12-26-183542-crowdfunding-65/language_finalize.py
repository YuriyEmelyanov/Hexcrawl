"""Preserve non-target forms and withhold two possible duplicate launches."""
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
sample = Path(sys.argv[1])
with sample.open() as records, (folder / "kickstarter-decisions.ndjson").open("w") as accepted, (folder / "kickstarter-holds.ndjson").open("w") as held:
    for line in records:
        row = json.loads(line)
        if "/projects/iume/" in row["canonical_url"] and "making" in row["canonical_url"]:
            row.update(status="withheld", reason="Same account and closely related offer. Separate original launches unverified.")
            output = held
        else:
            row.update(status="excluded_explicit_non_target_offer")
            output = accepted
        print(json.dumps(row, ensure_ascii=False), file=output)
