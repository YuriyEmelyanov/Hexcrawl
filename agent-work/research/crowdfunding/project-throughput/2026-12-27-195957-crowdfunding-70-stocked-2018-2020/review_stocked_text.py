"""Preserve material-checked offer types and exact campaign holds."""
import json
from pathlib import Path
import sys

directory=Path(sys.argv[1])
material=json.loads((directory/"material-checks.json").read_text())
reviewed=material["exact_primary_offer"]
holds=material["additional_holds"]
with (directory/"kickstarter-stocked-original-text-decisions.ndjson").open("w") as out, (
    directory/"kickstarter-stocked-original-text-manual-holds.ndjson"
).open("w") as stop:
    for row in map(json.loads,(directory/"stocked-merged-raw.ndjson").open()):
        key=str(row["native_id"])
        if key in holds:
            row.update(status="hold_possible_mixed_or_relaunch",material_basis=holds[key])
            print(json.dumps(row,ensure_ascii=False),file=stop)
            continue
        if key in reviewed:
            row.update(rule=reviewed[key]["rule"],material_basis=reviewed[key]["basis"])
        print(json.dumps(row,ensure_ascii=False),file=out)
