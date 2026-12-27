"""Issue three individually corroborated exclusions from archived rows and publisher evidence."""
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
authority = json.loads((folder/"primary-crosschecks.json").read_text())
resolved = set()
with (folder/"ulule-verified-decisions.ndjson").open("w") as out:
    for source in map(Path, sys.argv[1:]):
        for line in source.open():
            row = json.loads(line)
            title = row["title"]
            if title not in authority or title in resolved:
                continue
            row.update(status="excluded_verified_non_target_offer",**authority[title])
            resolved.add(title)
            print(json.dumps(row,ensure_ascii=False),file=out)
if resolved != authority.keys():
    raise ValueError(f"Unmatched project titles: {authority.keys() - resolved}")
