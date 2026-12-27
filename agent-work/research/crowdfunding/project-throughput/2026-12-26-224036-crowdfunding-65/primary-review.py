"""Preserve checked game evidence and one scope verdict after the manual text pass."""
import json
from pathlib import Path
import sys
base=Path(sys.argv[1])
rows={r["native_id"]:r for r in map(json.loads,(base/"ks-early.ndjson").read_text().splitlines())}
p=rows[1416129850]
ruling=dict(p,status="excluded_confirmed_non_hex_card_game",rule="Designer Jason Glover describes a two-player game with a line of six village cards and placement of competing army cards alongside them. No regional-hex play evidence. Contemporary review describes the launch offer composition.",
            sources=["https://www.thegamecrafter.com/games/four-tribes","https://fathergeek.com/four-tribes/"])
(base/"kickstarter-primary-decisions.ndjson").write_text(json.dumps(ruling,ensure_ascii=False)+"\n")
held=[
    dict(rows[1083353064],status="withheld",evidence="https://boardgamegeek.com/blog/3021/blogpost/53670/kickstarter-weekly-summary-sunday-1st-may-2016",later_edition="https://www.backerkit.com/projects/pocketoptiongames/devils-and-black-sheep-microgame-3-worldwide-editi",reason="Original 2016 crowdfunding archive is maintained separately from the later worldwide edition. The available original pitch lacks map form, and direct campaign access failed."),
    dict(rows[909304387],status="withheld",evidence="https://davidgaames.wordpress.com/category/kickstarter/",reason="Video Games category and commentary are insufficient to establish the project format or any secondary offer. Primary campaign body unavailable."),
    dict(rows[1244522489],status="withheld",evidence="https://www.goodreads.com/author/show/7807914.Eric_Westphal",reason="Book listing identifies a title in the same series. The observed campaign pitch does not establish exact published offer or whether there are mixed materials."),
]
(base/"material-checks.json").write_text(json.dumps(held,ensure_ascii=False,indent=2)+"\n")
holds=base/"kickstarter-early-holds.ndjson"
holds.write_text("".join(l+"\n" for l in holds.read_text().splitlines() if json.loads(l)["native_id"]!=1416129850))
