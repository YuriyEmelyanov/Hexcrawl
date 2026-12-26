"""Resolve two archived Boomstarter campaigns with corroborated creator/product identity."""
import gzip
import json
from pathlib import Path
import sys

folder = Path(__file__).parent
authority = json.loads((folder/"boomstarter-source-audit.json").read_text())
with gzip.open(Path(sys.argv[1]),"rt") as source:
    candidates = json.load(source)
confirmed = set()
with (folder/"boomstarter-decisions.ndjson").open("w") as out:
    for row in candidates:
        if row["platform"]!="Boomstarter" or (route:=row["native_route"]) not in authority:
            continue
        if row["verified_launch_year"]!=2012 or row["verdict"]!="unresolved" or route in confirmed:
            raise ValueError(f"Unexpected identity for {route}")
        row.update(native_id=route, identity_kind="native_creator_and_project_route",
                   canonical_url=row["native_campaign_url"],status="excluded_verified_non_target_offer",
                   **authority[route])
        confirmed.add(route)
        print(json.dumps(row,ensure_ascii=False),file=out)
if confirmed != authority.keys():
    raise ValueError("A required archived launch does not appear exactly once")
