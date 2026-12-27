"""Read selected source rows for date, original native route and campaign sponsorships."""
from collections import defaultdict
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import sys

source, archive, out = map(Path, sys.argv[1:4])
ids=set(map(int,sys.argv[4:]))
eligible=defaultdict(dict)
for row in map(json.loads,source.open()):
    if row["native_id"] in ids and row.get("source_capture"):
        eligible[row["source_capture"]][row["source_line"]]=row
obtained=[]
for snapshot, requested in eligible.items():
    with gzip.open(archive/snapshot,"rt") as file:
        for index,line in enumerate(file,1):
            if index>max(requested):
                break
            if index not in requested:
                continue
            witness=requested[index]
            entry=json.loads(line)
            entry=entry.get("data",entry)
            row=(entry.get("projects") or [entry])[witness["source_row_in_line"]]
            assert int(row["id"])==witness["native_id"]
            assert datetime.fromtimestamp(row["launched_at"],timezone.utc).isoformat()==witness["launch_utc"]
            url=row["urls"]["web"]["project"].split("?")[0].rstrip("/")
            assert url==witness["canonical_url"]
            assert row["state"]=="successful"
            obtained.append({
                "platform":"Kickstarter","native_id":witness["native_id"],"title":row["name"],
                "canonical_url":url,"launch_utc":witness["launch_utc"],"state":row["state"],
                "gross_sponsorships":row["backers_count"],"raw_pledged":row["pledged"],
                "raw_currency":row["currency"],"original_capture":snapshot,
                "original_source_line":index,"original_row_in_line":witness["source_row_in_line"],
            })
out.write_text(json.dumps(obtained,ensure_ascii=False,indent=2)+"\n")
