"""Resolve specific earlier holds using source-confirmed facts about the funded object."""
import json
from pathlib import Path
import sys

w, earlier, *sources = map(Path,sys.argv[1:])
rules=json.loads((w/"verified-ulule-exceptions.json").read_text())
counted={int(r["native_id"]) for p in (earlier/"ulule-full-text-decisions.ndjson",earlier/"ulule-live-venue-decisions.ndjson")
         for r in map(json.loads,p.open())}
with (w/"ulule-manual-purpose-decisions.ndjson").open("w") as out:
    for source in sources:
        for row in map(json.loads,source.open()):
            key=str(row["native_id"])
            if row["native_id"] in counted or key not in rules or row["status"]!="retrieved":
                continue
            category,fact=rules[key]
            row.pop("campaign_description",None)
            row.pop("campaign_uses",None)
            row.update(status="excluded_primary_funded_offer",rule=category,funding_fact=fact)
            print(json.dumps(row,ensure_ascii=False),file=out)
            counted.add(row["native_id"])
