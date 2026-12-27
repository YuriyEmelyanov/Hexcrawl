"""Preserve automatic matches that need more evidence separately from credited decisions."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
hold=set(json.loads((folder/"category-review.json").read_text())["held_positions"])
with (folder/"provisional.ndjson").open() as source, (folder/"kickstarter-category-holds.ndjson").open("w") as pending, (folder/"kickstarter-category-decisions.ndjson").open("w") as accepted:
    for position,line in enumerate(source,1):
        row=json.loads(line)
        if position in hold:
            row.update(status="withheld",reason="Mixed offer or original creator preview insufficient for final determination.")
        print(json.dumps(row,ensure_ascii=True),file=pending if position in hold else accepted)
