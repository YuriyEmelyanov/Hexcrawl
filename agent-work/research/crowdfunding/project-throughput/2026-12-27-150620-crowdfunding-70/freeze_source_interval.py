"""Freeze complete source responses within the archived cursor interval."""
import json
from pathlib import Path
import sys


def main():
    source, output = map(Path, sys.argv[1:3])
    start = int(sys.argv[3])
    with source.open("rb") as live, output.open("wb") as target:
        for index, line in enumerate(live, 1):
            if index < start:
                continue
            if not line.endswith(b"\n"):
                break
            row = json.loads(line)
            if row["queue_position"] != index:
                raise ValueError(f"Unexpected queue position at {index}")
            target.write(line)


if __name__ == "__main__":
    main()
