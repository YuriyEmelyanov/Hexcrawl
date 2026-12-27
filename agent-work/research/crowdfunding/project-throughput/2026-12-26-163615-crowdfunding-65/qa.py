"""Publish clear Kickstarter offers and preserve an ambiguous offer."""
import json
import sys
from pathlib import Path

with Path(sys.argv[2]).open("w") as holds:
    for row in map(json.loads, Path(sys.argv[1]).open()):
        if row["native_id"] == 1713375803:
            print(json.dumps({**row, "status": "hold_insufficient_offer", "reason": "The preview mentions a directorial debut without identifying the offered film or format."}, ensure_ascii=False), file=holds)
        else:
            print(json.dumps(row, ensure_ascii=False))
