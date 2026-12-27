"""Combine independently corroborated short offers with the adjudicated Ulule sample."""
import json,sys
from pathlib import Path
src,hold_path=sys.argv[1:]
with Path(hold_path).open("w") as hold:
    for row in map(json.loads,Path(src).open()):
        if row["native_id"]==79555 and row["platform"]=="Ulule":
            print(json.dumps({**row,"status":"hold_publishing_scope_ambiguous"},ensure_ascii=False),file=hold)
        else:
            print(json.dumps(row,ensure_ascii=False))
