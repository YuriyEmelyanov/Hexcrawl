"""Retrieve only public store metadata for named publisher-linked campaign holds."""
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

d=Path(sys.argv[1])
holds=[r for r in map(json.loads,(d/"kickstarter-original-author-link-holds.ndjson").open())
       if r["linked_class"]=="steam_work" and r["reason"]=="creator_link_does_not_independently_establish_exact_offer"]

def check(row):
    lookup=re.search(r"/app/(\d+)",row["publisher_link"])
    n=lookup[1]
    url=f"https://store.steampowered.com/api/appdetails?appids={n}&l=english"
    response=dict(native_id=row["native_id"],store_app_id=n,primary_lookup_url=url)
    try:
        with urlopen(Request(url,headers={"Accept":"application/json"}),timeout=10) as res:
            document=res.read(2_000_000)
        payload=json.loads(document).get(n,{})
        info=payload.get("data") or {}
        response.update(status="retrieved" if payload.get("success") else "unavailable",
                        payload_sha256=hashlib.sha256(document).hexdigest(),
                        store_title=info.get("name"),store_kind=info.get("type"),
                        developers=info.get("developers"),platforms=info.get("platforms"),
                        store_description=info.get("short_description"))
    except HTTPError as error:
        response.update(status="http_error",http=error.code,observed_error=str(error))
    except (URLError,TimeoutError,ValueError) as error:
        response.update(status="transport_or_format_error",observed_error=str(error))
    time.sleep(.65)
    return response

with ThreadPoolExecutor(max_workers=5) as pool, (d/"author-steam-metadata.ndjson").open("w") as out:
    tasks=[pool.submit(check,row) for row in holds]
    for task in as_completed(tasks):
        print(json.dumps(task.result(),ensure_ascii=False),file=out,flush=True)
