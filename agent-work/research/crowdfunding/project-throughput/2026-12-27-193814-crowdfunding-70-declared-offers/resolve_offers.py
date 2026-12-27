"""Preserve QA corrections and unresolved alias/format questions before native replay."""
import json
from pathlib import Path
import sys

d=Path(sys.argv[1])
manual=json.loads((d/"material-checks.json").read_text())
raw=list(map(json.loads,(d/"declared-offers-raw.ndjson").open()))
prior=list(map(json.loads,(d/"declared-offer-holds.ndjson").open()))
assert len({r["native_id"] for r in raw+prior})==len(raw)+len(prior)
accepted=[]
with (d/"kickstarter-declared-offers-holds.ndjson").open("w") as holds:
    for row in raw+prior:
        native=str(row["native_id"])
        if native in manual["additional_holds"]:
            row.update(status="hold_possible_mixed_or_target_scope", manual_hold=manual["additional_holds"][native])
        elif native in manual["exact_primary_offer"]:
            evidence=manual["exact_primary_offer"][native]
            row.update(status="excluded_explicit_non_target_offer",rule=evidence["rule"],basis=evidence["basis"],
                       original_offer_evidence=row["pitch"])
        if row["status"]=="excluded_explicit_non_target_offer":
            accepted.append(row)
        else:
            print(json.dumps(row,ensure_ascii=False),file=holds)
with (d/"kickstarter-declared-offers-decisions.ndjson").open("w") as out:
    for row in accepted:
        print(json.dumps(row,ensure_ascii=False),file=out)
