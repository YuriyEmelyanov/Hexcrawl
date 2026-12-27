"""Resolve specific prior Kickstarter holds with independent source evidence."""
import json
from pathlib import Path
import sys

repo, report_file, folder = map(Path, sys.argv[1:])
report = json.loads(report_file.read_text())
holds = {}
for path in report["method_audit"]["hold_refs"]:
    if "/kickstarter-" in path:
        for line in (repo / path).read_text().splitlines():
            row = json.loads(line)
            holds[row["native_id"]] = row
checks = json.loads((folder / "material-checks.json").read_text())
with (folder / "kickstarter-source-decisions.ndjson").open("w") as output:
    for finding in checks:
        record = holds[finding["native_id"]]
        record.pop("reason")
        record.update(finding)
        print(json.dumps(record, ensure_ascii=False), file=output)
