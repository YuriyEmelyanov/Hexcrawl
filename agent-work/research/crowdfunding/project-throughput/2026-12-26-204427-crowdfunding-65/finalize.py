"""Preserve checked explicit archive and verified creative offers."""
import gzip
import json
from pathlib import Path

root = Path(__file__).parent
manual = {json.loads(line)["native_id"] for pos in ("decisions","holds")
          for line in (root / f"kickstarter-early-{pos}.ndjson").open()}
exceptions = {
    "early": {
        1:"The pitch is fragmentary; inspect the actual funded medium.",
        9:"Website reviews in the description lack a sufficiently defined intended use.",
        38:"The source is a general parent story. Confirm what the network offers.",
        93:"Creator mentions earlier financing of the production mold. Resolve earlier launch versus the current offer.",
        100:"Title year conflicts with stated season. Verify the campaign version and alias.",
        103:"The campaign says works without identifying a definite creative product.",
    },
    "later": {
        20:"The app pitch does not establish the operation.",
        40:"Mixed LEGO lighting accessory. Confirm whether the campaign includes a play product.",
        42:"Mixed offer. Look up the contents of the planner and bundle before crediting.",
    },
}
accepted,holds=[],[]
for cohort, fields in exceptions.items():
    for position,line in enumerate((root/f"{cohort}-provisional.ndjson").open(),1):
        row=json.loads(line)
        if row["native_id"] in manual:
            continue
        if position in fields:
            row.update(status="withheld",reason=fields[position])
            holds.append(row)
        else:
            accepted.append(row)

materials={row["native_id"]:row for row in json.loads((root/"material-checks.json").read_text())}
with gzip.open(root/"guarded-stock.ndjson.gz","rt") as source:
    for line in source:
        row=json.loads(line)
        proof=materials.get(row["native_id"])
        if proof is None:
            continue
        if proof["decision"].startswith("excluded_"):
            row.update(status="excluded_local_hex_use",rule=proof["basis"],
                       source_url=proof["original_publisher"],
                       gross_campaign_sponsorships=proof["gross_campaign_sponsorships"])
            accepted.append(row)
        else:
            row.update(status="withheld",reason=proof["basis"])
            holds.append(row)

for filename, rows in [("kickstarter-stock-decisions.ndjson",accepted),("kickstarter-stock-holds.ndjson",holds)]:
    with (root/filename).open("w") as out:
        for row in rows:
            print(json.dumps(row,ensure_ascii=True),file=out)
