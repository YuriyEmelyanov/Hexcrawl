"""Draw the next Ulule slice from the pinned candidate stream after its literal-format pass."""
import argparse
import json
from pathlib import Path
import sys

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("stock", type=Path)
parser.add_argument("already_screened", type=Path)
parser.add_argument("--count", type=int, default=800)
args = parser.parse_args()
with args.already_screened.open() as file:
    screened = {json.loads(line)["native_id"] for line in file}
with args.stock.open() as file:
    selected = 0
    for line in file:
        if json.loads(line)["native_id"] in screened:
            continue
        sys.stdout.write(line)
        selected += 1
        if selected == args.count:
            break
