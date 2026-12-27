"""Summarize credited rows by their documented original launch years."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import sys

path=Path(sys.argv[1])
years=defaultdict(Counter)
for f in sorted(path.glob("*-decisions.ndjson")):
    with f.open() as file:
        for record in map(json.loads,file):
            start=str(record.get("launch_utc") or record.get("launch_window_utc", [None])[0])
            assert start[:4].isdigit(), (f.name,record["native_id"])
            years[record["platform"]][start[:4]]+=1
print(json.dumps(years,ensure_ascii=False,indent=2))
