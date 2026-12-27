"""Preserve original population identity fields needed for deterministic replay."""
import gzip
import json
from pathlib import Path
import sys
pilot,out=map(Path,sys.argv[1:3])
fields={"id","slug","date_start","date_end","finished","absolute_url","lang","status"}
for path in sorted(pilot.glob("new-*.json")):
    current=json.loads(path.read_text())
    for i, row in enumerate(current["projects"]):
        current["projects"][i]={k:v for k,v in row.items()
                               if k in fields or k.startswith(("name_","subtitle_"))}
    with gzip.open(out/(path.name+".gz"),"wt",encoding="utf-8") as file:
        json.dump(current,file,ensure_ascii=False)
