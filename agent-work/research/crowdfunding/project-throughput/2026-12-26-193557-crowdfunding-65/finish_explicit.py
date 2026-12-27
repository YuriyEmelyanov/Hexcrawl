"""Write checked offers using the actual deliverable rather than the matched phrase's category."""
import json
from pathlib import Path
import sys

source = Path(sys.argv[1])
rulings = json.loads(Path(sys.argv[2]).read_text())
for line in source.open():
    row = json.loads(line)
    identity = str(row["native_id"])
    if identity in rulings:
        row.update(candidate_rule=row["rule"], rule=rulings[identity],
                   status="excluded_explicit_non_target_offer")
        print(json.dumps(row, ensure_ascii=False))
