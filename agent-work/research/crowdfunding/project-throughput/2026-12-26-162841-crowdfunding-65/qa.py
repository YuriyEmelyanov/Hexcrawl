"""Preserve descriptions where the mentioned deliverable is insufficient on its own."""
import json
import sys
from pathlib import Path

ambiguous = {
    342813986: "Title and Fringe venue only. The pitch doesn't identify the deliverable.",
    297393531: "Title and venue only. The pitch doesn't identify the deliverable.",
}
with Path(sys.argv[2]).open("w") as holds:
    for row in map(json.loads, Path(sys.argv[1]).open()):
        reason = ambiguous.get(row["native_id"])
        if reason:
            print(json.dumps({**row, "status": "hold_insufficient_offer", "reason": reason}, ensure_ascii=False), file=holds)
        else:
            print(json.dumps(row, ensure_ascii=False))
