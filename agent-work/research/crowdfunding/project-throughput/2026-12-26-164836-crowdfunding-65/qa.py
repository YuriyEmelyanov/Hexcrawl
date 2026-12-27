"""Publish manually reviewed title/pitch pairs, retaining one conflict."""
import json
import sys
from pathlib import Path

with Path(sys.argv[1]).open("w") as holds:
    for row in map(json.loads, sys.stdin):
        if row["native_id"] == 707502370:
            print(json.dumps({**row, "status": "hold", "reason": "The title says outreach truck but the pitch describes an anti-poisoning campaign without identifying the offered part."}, ensure_ascii=False), file=holds)
        else:
            print(json.dumps(row, ensure_ascii=False))
