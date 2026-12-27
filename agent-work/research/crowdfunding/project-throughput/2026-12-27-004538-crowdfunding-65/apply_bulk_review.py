"""Restrict a generated candidate list to independently reviewed archive natives."""
import json
from pathlib import Path
import sys

source, review = map(Path, sys.argv[1:3])
approved = set(json.loads(review.read_text())["approved_native_ids"])
rows = [json.loads(line) for line in source.read_text().splitlines()]
present = {row["native_id"] for row in rows}
assert approved <= present, approved - present
for row in rows:
    if row["native_id"] in approved:
        print(json.dumps(row, ensure_ascii=False))
