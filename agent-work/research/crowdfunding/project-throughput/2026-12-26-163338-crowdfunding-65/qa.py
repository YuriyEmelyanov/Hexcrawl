"""Publish clear Kickstarter offers and preserve ambiguous theatre mentions."""
import json
import sys
from pathlib import Path

ambiguous = {393899588, 696028501}
with Path(sys.argv[2]).open("w") as holds:
    for row in map(json.loads, Path(sys.argv[1]).open()):
        if row["native_id"] in ambiguous:
            print(json.dumps({**row, "status": "hold_insufficient_offer", "reason": "Festival named but preview does not identify what is being funded."}, ensure_ascii=False), file=holds)
        else:
            print(json.dumps(row, ensure_ascii=False))
