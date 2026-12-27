"""Publish manually reviewed form rulings; discard rows present in the intervening batches."""
from pathlib import Path
import json
import sys
from urllib.parse import urlsplit
folder=Path(__file__).parent
repo=Path(sys.argv[1])
rulings=json.loads((folder/"rulings.json").read_text())
def key(row):
    return row["native_id"], urlsplit(row["canonical_url"]).path.strip("/").casefold()
previous_ids=set()
previous_routes=set()
for prior in ("2026-12-26-173140-crowdfunding-65", "2026-12-26-173620-crowdfunding-65"):
    for path in (repo/"agent-work/research/crowdfunding/project-throughput"/prior).glob("ulule-*ndjson"):
        for line in path.open():
            i, route = key(json.loads(line))
            previous_ids.add(i)
            previous_routes.add(route)
for platform, filename in [("kickstarter", "ks-auto.ndjson"), ("ulule", "ul-short-auto.ndjson")]:
    p=rulings[platform]
    with (folder/f"{platform}-decisions.ndjson").open("w") as decisions, (folder/f"{platform}-holds.ndjson").open("w") as held:
        for index,line in enumerate((folder/filename).open(),1):
            row=json.loads(line)
            i,route=key(row)
            if platform=="ulule" and (i in previous_ids or route in previous_routes):
                continue
            if str(index) in p["withheld"]:
                print(json.dumps({**row,"status":"withheld","reason":p["withheld"][str(index)]},ensure_ascii=False),file=held)
            else:
                status="exclude_out_of_scope" if platform=="kickstarter" else "excluded_explicit_non_target_offer"
                reason=p["overrides"].get(str(index),row["rule"])
                print(json.dumps({**row,"rule":reason,"status":status},ensure_ascii=False),file=decisions)
