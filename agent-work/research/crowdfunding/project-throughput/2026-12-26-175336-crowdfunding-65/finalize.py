"""Publish manually validated explicit-offer rows from the reproducible candidate pass."""
import json
from pathlib import Path
folder = Path(__file__).parent
qa = json.loads((folder / "qa.json").read_text())
for sources, platform in [(["ks-candidates.ndjson"], "kickstarter"),
                          (["ul-auto.ndjson", "ul-material-candidates.ndjson"], "ulule")]:
    with (folder / f"{platform}-decisions.ndjson").open("w") as decisions, (folder / f"{platform}-holds.ndjson").open("w") as holds:
        records = (line for name in sources for line in (folder / name).read_text().splitlines())
        for index, line in enumerate(records, 1):
            row = json.loads(line)
            withheld = qa.get(f"held_{platform}", {}).get(str(index))
            corrected = qa.get(f"adjusted_{platform}", {}).get(str(index))
            if withheld:
                print(json.dumps({**row, "status": "withheld", "reason": withheld}, ensure_ascii=False), file=holds)
            else:
                print(json.dumps({**row, "status": "excluded_explicit_non_target_offer",
                                  "rule": corrected or row["rule"]}, ensure_ascii=False), file=decisions)
