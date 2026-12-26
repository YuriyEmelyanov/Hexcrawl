"""Write reviewed original campaigns and a separately scoped marketplace launch."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
sources=json.loads((folder/"crumbling-evidence.json").read_text())
records=json.loads((folder/"crumbling-archive.json").read_text())
for row in records:
    evidence=sources["kickstarter_releases"][str(row["native_id"])]
    assert row["backer_count"] == evidence["sponsorships"]
    row.update(status="reviewed",rule=evidence["rule"],scope=evidence["status"],
               evidence=evidence.get("sources") or [evidence["source"]])
    print(json.dumps(row,ensure_ascii=False))
holiday=sources["backerkit"]["holiday"]
print(json.dumps({
    "platform":"BackerKit","native_id":"/c/projects/crumbling-keep-llc/crumbling-keep-holiday-extravaganza",
    "native_id_kind":holiday["native_project_id_kind"],"canonical_url":holiday["citation"],
    "launch_utc_interval":["2026-11-18T18:00:00Z","2026-12-01T22:00:00Z"],
    "title":"Crumbling Keep Holiday Extravaganza!","status":"reviewed",
    "rule":holiday["rule"],"scope":holiday["status"],"backers":holiday["gross_base_pledges"],
},ensure_ascii=False))
