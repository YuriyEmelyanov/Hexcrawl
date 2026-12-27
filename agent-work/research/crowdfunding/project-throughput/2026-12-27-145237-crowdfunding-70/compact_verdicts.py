"""Preserve original and latest archived holds, and retain counts reproducibly."""
import json
from pathlib import Path
import sys


def main():
    directory = Path(sys.argv[1])
    paths = [*directory.glob("ulule-*-decisions.ndjson"),
             *directory.glob("ulule-*-holds.ndjson")]
    for path in paths:
        new = path.with_suffix(".ndjson.tmp")
        with path.open() as original, new.open("w") as out:
            for line in original:
                row = json.loads(line)
                refs = row.get("earlier_hold_refs", [])
                if len(refs) > 2:
                    row["earlier_hold_record_count"] = len(refs)
                    row["earlier_hold_refs"] = [refs[0], refs[-1]]
                print(json.dumps(row, ensure_ascii=False), file=out)
        new.replace(path)


if __name__ == "__main__":
    main()
