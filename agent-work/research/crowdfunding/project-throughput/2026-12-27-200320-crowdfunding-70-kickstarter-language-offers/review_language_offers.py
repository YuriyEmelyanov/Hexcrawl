"""Write confirmed archive and manually verified language-offer decisions."""
import json
from pathlib import Path
import sys

directory=Path(sys.argv[1])
case=json.loads((directory/"material-checks.json").read_text())["primary_followups"][0]
with (directory/"kickstarter-original-language-decisions.ndjson").open("w") as out:
    for row in map(json.loads,(directory/"named-product-raw.ndjson").open()):
        print(json.dumps(row,ensure_ascii=False),file=out)
    for row in map(json.loads,(directory/"kickstarter-named-product-holds.ndjson").open()):
        if row["native_id"]!=case["native_id"]:
            continue
        row.update(status="excluded_explicit_non_target_offer",
                   rule="primary_cookbook_with_video_game_theme",primary_source=case["url"],
                   gross_campaign_backers=case["gross_campaign_backers"],primary_basis=case["basis"])
        print(json.dumps(row,ensure_ascii=False),file=out)
