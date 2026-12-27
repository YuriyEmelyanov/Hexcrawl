"""Withhold inspected ambiguous offers and misleading matches prior to accounting."""
import json
from pathlib import Path
import sys

directory = Path(sys.argv[1])
flags = json.loads((directory / "exceptions.json").read_text())
for path in sorted(directory.glob("*-decisions.ndjson")):
    if "manual" in path.name or "primary-regional" in path.name or path.name.startswith("kickstarter-") and path.with_name(path.name.replace("-decisions","-quality-holds")).exists():
        continue
    kept, held = [], []
    for row in map(json.loads,path.open()):
        reason = flags.get(row["platform"], {}).get(str(row["native_id"]))
        if reason:
            row.update(status="withheld",reason=reason)
            held.append(row)
        else:
            kept.append(row)
    for file,rows in ((path,kept),(path.with_name(path.name.replace("-decisions","-quality-holds")),held)):
        file.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows))
