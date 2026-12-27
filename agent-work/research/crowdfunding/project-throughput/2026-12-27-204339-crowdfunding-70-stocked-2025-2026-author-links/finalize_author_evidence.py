"""Preserve material-checked creator offers and loaded archive scope evidence."""
import json
from pathlib import Path
import sys
d=Path(sys.argv[1])
m=json.loads((d/"material-checks.json").read_text())
resolved={}
for path in ("author-link-positive.ndjson","author-steam-resolved.ndjson","publisher-type-positive.ndjson"):
    for row in map(json.loads,(d/path).open()):
        resolved.setdefault(row["native_id"],row)
held={}
for row in map(json.loads,(d/"kickstarter-original-author-link-holds.ndjson").open()):
    held[row["native_id"]]=row
for group in ("confirmed_regional_material","strong_negative"):
    for n,r in m[group].items():
        native=int(n)
        assert native in held
        resolved[native]=dict(held[native],**r)
for n,why in m["manual_holds"].items():
    native=int(n)
    if row:=resolved.pop(native,None):
        held[native]=row
    if native in held:
        held[native].update(status="hold_unresolved_edition_or_scope",primary_check=why)
with (d/"kickstarter-original-recent-author-decisions.ndjson").open("w") as out:
    for n,r in sorted(resolved.items()):
        print(json.dumps(r,ensure_ascii=False),file=out)
with (d/"kickstarter-original-recent-author-holds.ndjson").open("w") as out:
    for n,r in sorted(held.items()):
        if n not in resolved:
            print(json.dumps(r,ensure_ascii=False),file=out)
