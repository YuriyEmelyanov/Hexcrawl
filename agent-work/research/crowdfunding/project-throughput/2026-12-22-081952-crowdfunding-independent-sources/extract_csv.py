"""Convert the pinned Kickstarter CSV exports to positional review inputs."""
import argparse
import csv
import json
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit


def extract(path, source_line=1):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        reader.fieldnames
        while True:
            line = source_line + reader.line_num
            row = next(reader, None)
            if row is None:
                break
            if not (row.get("id") or "").isdigit():
                continue
            category = row["category"]
            try:
                category = json.loads(category)["slug"]
            except (TypeError, ValueError, KeyError):
                category = None
            try:
                project = json.loads(row["urls"])["web"]["project"]
                parsed = urlsplit(project)
                project = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, "", ""))
            except (TypeError, ValueError, KeyError):
                project = None
            yield [
                int(row["id"]), row["name"], row["launched_at"], row["blurb"],
                category, row["slug"], project, row["state"], line,
            ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_file", type=Path)
    args = parser.parse_args()
    print(json.dumps(list(extract(args.csv_file)), ensure_ascii=False))
