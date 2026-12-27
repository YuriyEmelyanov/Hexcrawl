"""Write native decisions and preserve rows with insufficient or mixed evidence."""
from pathlib import Path
import json
root = Path(__file__).parent
hold_evidence = json.loads((root / "hold-evidence.json").read_text())
verdicts = {}
for reason, numbers in json.loads((root / "rulings.json").read_text()).items():
    for number in numbers:
        if number in verdicts:
            raise ValueError(f"Ambiguous duplicate ruling on row {number}")
        verdicts[number] = reason
with (root / "ks-sample.ndjson").open() as source, (root / "kickstarter-decisions.ndjson").open("w") as out, (root / "kickstarter-holds.ndjson").open("w") as hold:
    for number, line in enumerate(source, 1):
        row = json.loads(line)
        if number in verdicts:
            print(json.dumps({**row, "status": "excluded_explicit_non_target_offer",
                              "rule": verdicts[number]}, ensure_ascii=False), file=out)
        else:
            unresolved = hold_evidence.get(str(number), {})
            reason = unresolved.get("reason", "Campaign pitch does not establish a single eligible or excluded format, with possible scope overlap and aliases requiring corroboration.")
            print(json.dumps({**row, "status": "withheld", "reason": reason,
                              "primary_evidence": unresolved.get("evidence")},
                             ensure_ascii=False), file=hold)
