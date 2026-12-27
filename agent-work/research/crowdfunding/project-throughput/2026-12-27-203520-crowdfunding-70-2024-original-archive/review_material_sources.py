"""Reconcile positive original offer records with material-specific QA overrides."""
from collections import Counter
import json
from pathlib import Path
import sys

p=Path(sys.argv[1])
m=json.loads((p/"material-checks.json").read_text())
raw_names=["material-raw.ndjson","archive/declared-offers-raw.ndjson",
           "archive/specific-offer-raw.ndjson","archive/named-product-raw.ndjson",
           "author-link-positive.ndjson","author-steam-resolved.ndjson"]
hold_names=["kickstarter-material-raw-holds.ndjson","archive/declared-offer-holds.ndjson",
            "archive/specific-offer-holds.ndjson","archive/kickstarter-named-product-holds.ndjson"]
proposed={}
holds={}
counts=Counter()
for name in raw_names:
    for row in map(json.loads,(p/name).open()):
        n=row["native_id"]
        proposed.setdefault(n,row)
        counts[name]+=1
for name in hold_names:
    for row in map(json.loads,(p/name).open()):
        n=row["native_id"]
        holds.setdefault(n,row)
        counts[name]+=1
for row in map(json.loads,(p/"kickstarter-original-author-link-holds.ndjson").open()):
    if str(row["native_id"]) in m["exact_primary_offer"]:
        proposed.setdefault(row["native_id"],row)
        counts["primary_catalog_followups"]+=1
keys=sorted(proposed.keys() | holds.keys())
with (p/"kickstarter-original-material-decisions.ndjson").open("w") as out, (
    p/"kickstarter-original-material-holds.ndjson").open("w") as stop:
    for n in keys:
        native=str(n)
        row=proposed.get(n) or holds[n]
        if native in m["additional_holds"]:
            row.update(status="hold_mixed_alias_or_unclear_material",material_basis=m["additional_holds"][native])
            print(json.dumps(row,ensure_ascii=False),file=stop)
        elif native in m["exact_primary_offer"]:
            evidence=m["exact_primary_offer"][native]
            row.update(status="excluded_explicit_non_target_offer",rule=evidence["rule"],material_basis=evidence["basis"])
            print(json.dumps(row,ensure_ascii=False),file=out)
        elif n in holds:
            print(json.dumps(holds[n],ensure_ascii=False),file=stop)
        else:
            print(json.dumps(row,ensure_ascii=False),file=out)
(p/"merge-audit.json").write_text(json.dumps(dict(counts),indent=2)+"\n")
