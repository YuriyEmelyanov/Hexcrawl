"""Subtract earlier archived preview decisions and unresolved samples before slicing."""
import json
from pathlib import Path
import sys

pool = Path(sys.argv[1])
previous = {json.loads(line)["native_id"] for filename in sys.argv[3:]
            for line in Path(filename).read_text().splitlines() if line}
remaining = [line for line in pool.read_text().splitlines()
             if json.loads(line)["native_id"] not in previous]
sample = remaining[:int(sys.argv[2])]
for line in sample:
    print(line)
print(json.dumps({"eligible":len(remaining),"sample":len(sample)}),file=sys.stderr)
