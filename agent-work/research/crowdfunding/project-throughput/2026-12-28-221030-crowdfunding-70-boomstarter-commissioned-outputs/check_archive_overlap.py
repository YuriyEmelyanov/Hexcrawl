"""Find already recovered or attempted exact public archive ranges."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

out=Path(sys.argv[1])
root=Path(sys.argv[2])/"agent-work/research/crowdfunding/project-throughput"
files=[]
keys={}
for path in root.glob("*/*"):
    if not path.is_file() or path.suffix not in (".gz",".json",".ndjson"):
        continue
    if not re.search(r"warc|crawl|review|attempt|capture|description|cursor|recovery",path.name,re.I):
        continue
    try:
        if path.suffix==".gz":
            with gzip.open(path,"rt") as stream:
                text=stream.read()
        else:
            text=path.read_text()
    except (OSError,ValueError):
        continue
    if "CC-MAIN-2018-51" not in text and "CC-MAIN-2023-50" not in text:
        continue
    try:
        pending=[json.loads(text)]
    except ValueError:
        pending=[]
        for line in text.splitlines():
            if "CC-MAIN-2018-51" not in line and "CC-MAIN-2023-50" not in line:
                continue
            try:
                pending.append(json.loads(line))
            except ValueError:
                continue
    found=0
    while pending:
        row=pending.pop()
        if isinstance(row,list):
            pending.extend(row)
        if not isinstance(row,dict):
            continue
        pending.extend(row.values())
        indexed=row.get("filename") or row.get("warc_filename")
        locator=row.get("source_locator") or {}
        if not indexed and row.get("source_url") and isinstance(locator,dict):
            indexed=urlsplit(row["source_url"]).path.lstrip("/")
        offset=row.get("offset") or row.get("warc_offset") or (locator.get("offset") if isinstance(locator,dict) else None)
        length=row.get("length") or row.get("warc_length") or (locator.get("length") if isinstance(locator,dict) else None)
        if indexed and "warc.gz" in str(indexed) and offset is not None and length is not None:
            clean=urlsplit(str(indexed)).path.lstrip("/")
            target=(clean,str(offset),str(length))
            keys.setdefault(target,str(path.relative_to(Path(sys.argv[2]))))
            found+=1
    if found:
        files.append([str(path.relative_to(Path(sys.argv[2]))),found])
cursor=Counter()
queue=[]
for index,line in enumerate((out/"native-recovery-queue.ndjson").open()):
    row=json.loads(line)
    identity=(row["filename"],str(row["offset"]),str(row["length"]))
    prior=keys.get(identity)
    if prior:
        cursor["prior_exact_archive_range"]+=1
        if index<48:
            cursor["pilot_prior_archive_range"]+=1
    else:
        cursor["new_range_inventory"]+=1
        if row.get("frame_native_id"):
            cursor["new_with_exact_residual_native_match"]+=1
    queue.append(dict(row,queue_position=index,prior_range_source=prior))
with (out/"overlap-cursor.ndjson").open("w") as stream:
    for row in queue:
        print(json.dumps(row,ensure_ascii=False),file=stream)
audit={"sources":sorted(files),"prior_ranges":len(keys),"counts":dict(cursor)}
(out/"exact-archive-overlap.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit["counts"],flush=True)
