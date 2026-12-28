"""Measure availability of public canonical Kickstarter snapshots by creator prefix."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from urllib.parse import urlencode

base = "https://web.archive.org/cdx/search/cdx"
target=Path(sys.argv[1])
target.mkdir(parents=True,exist_ok=True)
first,last,*prefixes=sys.argv[2:]
assert first.isdecimal() and last.isdecimal()
fields="urlkey,timestamp,original,mimetype,statuscode,digest,length"
form=r"original:^https?://(?:www\.)?kickstarter\.com/projects/[^/?#]+/[^/?#]+/description/?$"

def request(prefix):
    if not prefix.isalnum():
        raise ValueError("expected creator path prefix")
    file=target/f"wayback-partition-{prefix}.json"
    parameters=[("url",f"www.kickstarter.com/projects/{prefix}*"),("from",first),("to",last),
                ("output","json"),("filter","statuscode:200"),("filter","mimetype:text/html"),
                ("filter",form),("collapse","urlkey"),("fl",fields),("limit","5000")]
    query=base+"?"+urlencode(parameters)
    result=subprocess.run(["curl","-LsS","--max-time","55","-o",str(file),"-w","%{http_code} %{size_download}",query],
                          capture_output=True,text=True,check=False)
    return {"prefix":prefix,"file":file.name,"public_query":query,
            "transport":result.stdout,"observed_error":result.stderr.strip(),
            "curl_exit":result.returncode,
            "downloaded_body_sha256":sha256(file.read_bytes()).hexdigest() if file.exists() else None}

with (target/"partitioned-transport.ndjson").open("w") as log, ThreadPoolExecutor(max_workers=5) as pool:
    for record in pool.map(request,prefixes):
        print(json.dumps(record),file=log,flush=True)
        print(record["prefix"],record["transport"],record["observed_error"],flush=True)
