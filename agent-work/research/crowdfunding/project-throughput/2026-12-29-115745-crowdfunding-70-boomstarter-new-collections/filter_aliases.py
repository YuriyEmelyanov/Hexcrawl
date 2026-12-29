"""Carry forward unresolved alias pairs and preserve documented distinct editions."""
import json
from pathlib import Path
root=Path(__file__).parent
approved=json.loads((root/"reviewed-distinct-pairs.json").read_text())
raw=set()
for name in ("inherited-alias-blocks.tsv","new-alias-candidates.tsv","population-alias-candidates.tsv"):
    raw.update((root/name).read_text().splitlines())
ordered={}
for line in sorted(raw):
    a=line.split("\t")
    if len(a)==5:
        pair=",".join(str(i) for i in sorted((int(a[0]),int(a[2]))))
        if pair not in approved:
            ordered[pair]=line
(root/"alias-blocks.tsv").write_text("".join(s+"\n" for s in ordered.values()))
print("withheld alias pairs",len(ordered))
