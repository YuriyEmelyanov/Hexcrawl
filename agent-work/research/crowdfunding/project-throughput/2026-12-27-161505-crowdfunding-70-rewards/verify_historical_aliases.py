"""Verify same-native Kickstarter URL aliases by their full original launch date."""
from datetime import datetime
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

source,residual,destination=map(Path,sys.argv[1:4])
rows=list(map(json.loads,source.open()))
validated={}
wanted={row["native_id"] for row in rows if not row.get("reason")}
for row in map(json.loads,residual.open()):
    if row["native_id"] not in wanted or not row.get("launch_utc") or not row.get("canonical_url"):
        continue
    anchor=datetime.fromisoformat(row["launch_utc"])
    verified=(anchor,row["canonical_url"])
    if row["native_id"] in validated and validated[row["native_id"]]!=verified:
        raise ValueError(f'Conflicting dated inventory rows for {row["native_id"]}')
    validated[row["native_id"]]=verified
with destination.open("w") as stream:
    for row in rows:
        native=row["native_id"]
        if not row.get("reason"):
            original,canonical=validated[native]
            archived=datetime.fromisoformat(row["launch_utc"])
            if archived!=original:
                row={**row,"reason":"original_launch_time_differs_from_saved_native_inventory"}
            elif urlsplit(row["canonical_url"]).path!=urlsplit(canonical).path:
                row["verified_public_route_alias"]={
                    "current_inventory_url":canonical,"native_id":native,
                    "identity_match":"Embedded native ID and identical exact UTC launch time."
                }
        print(json.dumps(row,ensure_ascii=False),file=stream)
