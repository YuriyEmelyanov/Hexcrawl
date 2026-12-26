"""Generate Kickstarter row-level verdicts from reviewed source evidence."""
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
sample = Path(sys.argv[1])
cohort = sys.argv[2]
rulings = {}
for reason, numbers in json.loads((folder/f"ks-{cohort}-groups.json").read_text()).items():
    for position in numbers:
        if position in rulings:
            raise ValueError(f"Multiple verdicts on archived row {position}")
        rulings[position] = reason
with sample.open() as records, (folder/f"kickstarter-{cohort}-decisions.ndjson").open("w") as accepted, (folder/f"kickstarter-{cohort}-holds.ndjson").open("w") as held:
    for position, line in enumerate(records, 1):
        row = json.loads(line)
        if position in rulings:
            row.update(status="excluded_explicit_non_target_offer",rule=rulings[position])
            output = accepted
        else:
            row.update(status="withheld",reason="Original launch identity or independently corroborated offer and scope not established.")
            output = held
        print(json.dumps(row,ensure_ascii=False),file=output)
