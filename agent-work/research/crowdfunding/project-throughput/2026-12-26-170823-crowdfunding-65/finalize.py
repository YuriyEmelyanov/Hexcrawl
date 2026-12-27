"""Join explicit scope decisions to the sampled original campaign rows."""
import json
from pathlib import Path
import sys

sample, reasons = map(Path, sys.argv[1:3])
reviewed = dict(line.rstrip("\n").split("\t", 1) for line in reasons.open())
for index, line in enumerate(sample.open(), 1):
    record = json.loads(line)
    rule = reviewed.get(str(index))
    if rule:
        print(json.dumps({**record, "status": "exclude_out_of_scope", "rule": rule}, ensure_ascii=False))
