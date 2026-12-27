"""Preserve concrete offer decisions and unresolved candidate offers from archived descriptions."""
import json
from pathlib import Path
import sys

folder = Path(sys.argv[1])
for filename, plan in json.loads((folder/"match-rulings.json").read_text()).items():
    reviewed = folder/(Path(filename).stem+"-decisions.ndjson")
    unresolved = folder/(Path(filename).stem+"-holds.ndjson")
    with (folder/filename).open() as source, reviewed.open("w") as accepted, unresolved.open("w") as holds:
        for index, line in enumerate(source, 1):
            row = json.loads(line)
            if index in plan.get("hold", []) or row["native_id"] in plan.get("hold_native_ids", []):
                row.update(status="withheld",reason="Identity, specific medium, project purpose or regional application requires primary evidence.")
                output = holds
            else:
                corrected = plan["rule_overrides"].get(str(index))
                if corrected:
                    row.update(candidate_rule=row["rule"],rule=corrected)
                row["status"] = "excluded_explicit_non_target_offer"
                output = accepted
            print(json.dumps(row,ensure_ascii=False),file=output)
