"""Preserve complete API receipts and assign only preliminary scope strata."""
import json
from pathlib import Path
from screen import MIXED, TARGET, norm

root = Path(__file__).parent
live = root/"captures.ndjson"
frozen = root/"captures-snapshot.ndjson"
records = live.read_bytes().split(b"\n")[:-1]
holds = {}
for line in records:
    row=json.loads(line)
    ident=row["native_id"]
    assert ident not in holds
    if row.get("http_status")!=200 or row.get("failure"):
        holds[ident]="original_unavailable"
        continue
    body=norm(" ".join([row["title"],row["pitch"],*row["fields"]["description"]["paragraphs"],
                          *row["fields"]["description_funding"]["paragraphs"],*map(str,row["reward_titles"])]))
    holds[ident] = "tabletop_game_or_mixed" if MIXED.search(body) or TARGET.search(body) else "explicit_funded_output_needs_review"
frozen.write_bytes(b"".join(line+b"\n" for line in records))
(root/"inherited-holds.json").write_text(json.dumps(holds,separators=(",",":"))+"\n")
print(len(records))
