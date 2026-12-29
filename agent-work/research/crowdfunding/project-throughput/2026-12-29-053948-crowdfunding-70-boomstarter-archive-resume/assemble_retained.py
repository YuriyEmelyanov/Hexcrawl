"""Rebase retained, original first-party bodies on the current open native-ID queue."""

import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path)
parser.add_argument("previous_batches", type=Path, nargs="+")
args = parser.parse_args()
root = args.output
with (root/"joined.ndjson").open() as f:
    open_ids = {row["native_id"] for row in map(json.loads,f)}
with (root/"primary-bulk-queue.ndjson").open() as f:
    fresh_ids = {row["native_id"] for row in map(json.loads,f)}
eligible = open_ids - fresh_ids
choices = {}
for previous in args.previous_batches:
    for name in ("retained-first-pass.ndjson","primary-captures.ndjson","primary-bulk-snapshot.ndjson"):
        path = previous/name
        if not path.exists():
            continue
        with path.open() as f:
            for r in map(json.loads,f):
                ident = r.get("native_id")
                if r.get("status") != "ready_to_review" or ident not in eligible:
                    continue
                stored = choices.get(ident)
                if stored is None or len(r.get("story","")) > len(stored.get("story","")):
                    choices[ident] = dict(r,prior_capture_batch=previous.name,prior_capture_file=name)
assert not fresh_ids & choices.keys()
with (root/"retained-first-pass.ndjson").open("w") as f:
    for ident in sorted(choices):
        print(json.dumps(choices[ident],ensure_ascii=False),file=f)
