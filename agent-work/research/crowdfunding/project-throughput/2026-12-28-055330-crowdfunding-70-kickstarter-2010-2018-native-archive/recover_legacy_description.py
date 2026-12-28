"""Reopen captures whose original description used an unrecognized HTML class."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import sys

from lxml import html
from kickstarter_wayback import class_elements, clean, read_capture, project_url

folder=Path(sys.argv[1])
cutoff=datetime.fromisoformat(sys.argv[2])
queue = {(row["original_url"],row["capture"]):row
         for row in map(json.loads,(folder/"archive-queue.ndjson").open())}
stock = {project_url(row["canonical_url"]):row
         for row in map(json.loads,(folder/"route-stock.ndjson").open())}
def local_recovery(row,path):
    physical=path.read_bytes()
    if sha256(physical).hexdigest()!=row["source_sha256"]:
        return None
    d=html.fromstring(physical,parser=html.HTMLParser(encoding="utf-8"))
    recovered=max((clean(item.text_content()) for item in class_elements(d,"js-full-description")),key=len,default="")
    return {**row,"story":recovered[:25000]} if recovered else None

def fetch(row):
    cached = folder/"layout-probe"/f"{row['native_id']}.html"
    result=local_recovery(row,cached) if cached.exists() else None
    if not result:
        result=read_capture(queue[row["original_url"],row["capture"]],stock)
    if result.get("native_id")!=row["native_id"] or result.get("source_sha256")!=row["source_sha256"]:
        return None,{**{key:row[key] for key in ("native_id","archive_url","source_sha256")},
                     "status":"source_missing_or_digest_changed","observed_error":result.get("error")}
    if not result.get("story"):
        return None,{**{key:row[key] for key in ("native_id","archive_url","source_sha256")},
                     "status":"description_unavailable_in_original_html"}
    return result,{**{key:row[key] for key in ("native_id","archive_url","source_sha256")},
                   "status":"recovered_from_original_html","description_chars":len(result["story"])}

resume=json.loads((folder/"parser-resume.json").read_text())
initial_rows=resume["complete_initial_capture_rows"]
recovery_log=folder/"parser-recovery-attempts.ndjson"
seen={row["native_id"] for row in map(json.loads,recovery_log.open())} if recovery_log.exists() else set()
with (folder/"parser-recovery-results.ndjson").open("a") as out,      (folder/"parser-recovery-attempts.ndjson").open("a") as log,      ThreadPoolExecutor(max_workers=14) as pool:
    while datetime.now(timezone.utc)<cutoff:
        pool_rows=[]
        for index,line in enumerate((folder/"retrieved-results.ndjson").open()):
            if index>=initial_rows:
                break
            if not line.endswith("\n"):
                continue
            row=json.loads(line)
            if (row.get("native_id") and not row.get("story") and
                row.get("source_sha256") and row["native_id"] not in seen):
                pool_rows.append(row)
        pool_rows=pool_rows[:60]
        if not pool_rows:
            break
        seen.update(row["native_id"] for row in pool_rows)
        futures=[pool.submit(fetch,row) for row in pool_rows]
        for future in as_completed(futures):
            body,status=future.result()
            print(json.dumps(status,ensure_ascii=False),file=log,flush=True)
            if body:
                print(json.dumps(body,ensure_ascii=False),file=out,flush=True)
