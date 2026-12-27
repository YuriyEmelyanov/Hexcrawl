"""Retrieve the public operator's full project details for unresolved known Ulule IDs."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

source,out,*prior=[Path(value) for value in sys.argv[1:]]
used={row["native_id"] for p in prior for row in map(json.loads,p.open())}

def fetch(row):
    native = row["native_id"]
    url = f"https://api.ulule.com/v1/projects/{native}"
    try:
        p = subprocess.run(
            ["curl","--silent","--show-error","--max-time","9","--write-out","\n%{http_code}",url],
            capture_output=True, timeout=11, check=False,
        )
        payload, _, code = p.stdout.rpartition(b"\n")
        if p.returncode!=0 or code!=b"200":
            return {"native_id":native,"source_url":url,"status":"unavailable","http":code.decode("ascii","replace"),"curl_exit":p.returncode}
        data = json.loads(payload)
        if data.get("id") != native or data.get("date_start","")[:10] != row["launch_utc"][:10]:
            return {"native_id":native,"source_url":url,"status":"native_identity_or_date_conflict"}
        if data.get("absolute_url","").rstrip("/") != row["canonical_url"].rstrip("/") or data.get("finished") is not True:
            return {"native_id":native,"source_url":url,"status":"route_or_phase_conflict"}
        lang = data.get("lang") or "fr"
        return dict(
            row, source_url=url, status="retrieved",
            body_hash=sha256(payload).hexdigest(),
            source_fields=["description_"+lang,"description_funding_"+lang],
            campaign_description=data.get("description_"+lang),
            campaign_uses=data.get("description_funding_"+lang),
            language=lang,
        )
    except (subprocess.TimeoutExpired, ValueError, UnicodeError) as error:
        return {"native_id":native,"source_url":url,"status":"unavailable","error_type":type(error).__name__}

with source.open() as file, out.open("w") as stream, ThreadPoolExecutor(max_workers=6) as pool:
    rows=[row for row in map(json.loads,file) if row["native_id"] not in used]
    for row in pool.map(fetch,rows):
        print(json.dumps(row,ensure_ascii=False),file=stream,flush=True)
