"""Write source-linked dispositions for one reproducible Ulule creator-pitch slice."""
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
sample = Path(sys.argv[1])
rulings = {}
for reason, numbers in json.loads((folder / "ul-groups.json").read_text()).items():
    for number in numbers:
        if number in rulings:
            raise ValueError(f"Multiple verdicts on archived row {number}")
        rulings[number] = reason
with sample.open() as file, (folder / "ulule-decisions.ndjson").open("w") as decided, (folder / "ulule-holds.ndjson").open("w") as unresolved:
    for number, line in enumerate(file, 1):
        row = json.loads(line)
        if number in rulings:
            print(json.dumps({**row, "status": "excluded_explicit_non_target_offer",
                              "rule": rulings[number]}, ensure_ascii=False), file=decided)
        else:
            print(json.dumps({**row, "status": "withheld",
                              "reason": "Specific deliverable, original project identity, or thematic scope needs corroboration beyond the archived text."},
                             ensure_ascii=False), file=unresolved)
