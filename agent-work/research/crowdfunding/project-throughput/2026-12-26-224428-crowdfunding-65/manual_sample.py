"""Generate the next fixed manual slice outside all template matches."""
import json
from pathlib import Path
import sys
base=Path(sys.argv[1])
guard={json.loads(l)["native_id"] for l in (base/"provisional.ndjson").read_text().splitlines()}
rows=[l for l in (base/"short-stock.ndjson").read_text().splitlines() if json.loads(l)["native_id"] not in guard]
(base/"ulule-sample.ndjson").write_text("\n".join(rows[:560])+"\n")
