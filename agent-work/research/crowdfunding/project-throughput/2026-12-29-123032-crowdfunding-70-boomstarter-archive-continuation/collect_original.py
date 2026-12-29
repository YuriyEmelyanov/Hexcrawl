"""Reopen public WARC byte slices named by validated Planeta index receipts."""
import argparse
from concurrent.futures import ThreadPoolExecutor,as_completed
from hashlib import sha256
import gzip
import json
from pathlib import Path
import re
import time
from threading import Event,Lock
from urllib.parse import urlsplit
from urllib.request import Request,urlopen
from urllib.error import HTTPError,URLError
from lxml import html
from native_archive import record_pages, route
from collections import Counter

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("index",type=Path)
p.add_argument("out",type=Path)
p.add_argument("--roster",type=Path,required=True)
p.add_argument("--open-ids",type=Path)
p.add_argument("--all-captures",action="store_true")
p.add_argument("--max-versions-per-id",type=int,default=2)
p.add_argument("--collection",action="append")
p.add_argument("--limit",type=int,default=80)
a=p.parse_args()
stop=Event()
pace=Lock()
last_request=0.0
project=re.compile(r"^/campaigns/([^/?#]{2,130})/?$")
digits=re.compile(r"^[0-9]+$")
warc_path=re.compile(r"^crawl-data/CC-MAIN-[0-9-]+/segments/[0-9.]+/warc/CC-MAIN-[0-9A-Za-z.-]+\.warc\.gz$")

roster={}
for row in map(json.loads,a.roster.open()):
    roster[row["route"]]=row["native_id"]
if a.open_ids:
    open_ids=set(json.loads(a.open_ids.read_text()))
    roster={r:i for r,i in roster.items() if i in open_ids}
def key(r):
    i=r["expected_native_id"]
    return (i,r["capture_timestamp"],r["url"]) if a.all_captures else i

best={}
for file in sorted(a.index.glob("*.ndjson")):
    with file.open() as handle:
        for record in map(json.loads,handle):
            loc=urlsplit(record["url"])
            native_route=route(record["url"])
            if native_route not in roster or loc.query or loc.fragment:
                continue
            if record.get("mime-detected",record.get("mime")) not in {"text/html","application/xhtml+xml"}:
                continue
            if str(record.get("status",200)) != "200":
                continue
            ident=roster[native_route]
            record.update(route=native_route,expected_native_id=ident)
            position=key(record)
            previous=best.get(position)
            if previous is None or (int(record["length"]),record["capture_timestamp"])>(int(previous["length"]),previous["capture_timestamp"]):
                best[position]=record

def get(row):
    global last_request
    loc=row["filename"]
    begin,count=int(row["offset"]),int(row["length"])
    evidence=dict(row)
    if stop.is_set():
        return dict(evidence,transport="paused",error="previous HTTP restriction")
    if not warc_path.fullmatch(loc) or not 1<=count<=1_400_000 or begin<0:
        return dict(evidence,transport="invalid_warc_locator")
    try:
        req=Request("https://data.commoncrawl.org/"+loc,headers={"Range":f"bytes={begin}-{begin+count-1}","User-Agent":"HexCrawlResearch/1.0"})
        with pace:
            time.sleep(max(0,last_request+0.24-time.monotonic()))
            last_request=time.monotonic()
        if stop.is_set():
            return dict(evidence,transport="paused",error="previous HTTP restriction")
        with urlopen(req,timeout=12) as res:
            content_range=res.headers.get("Content-Range","")
            match=re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)",content_range)
            if res.status!=206 or not match or int(match[1])!=begin or int(match[2])!=begin+count-1:
                return dict(evidence,transport="unexpected_content_range",content_range=content_range)
            data=res.read(count+1)
        if len(data)!=count:
            return dict(evidence,transport="incomplete_gzip_range")
        payload=gzip.decompress(data)
        warc_header,_,response=payload.partition(b"\r\n\r\n")
        http_header,_,body=response.partition(b"\r\n\r\n")
        if not body or b"HTTP/" not in http_header[:9]:
            return dict(evidence,transport="not_a_response_warc")
        uri=next((x.split(b":",1)[1].strip().decode("utf-8") for x in warc_header.splitlines() if x.lower().startswith(b"warc-target-uri:")),None)
        if uri is None:
            return dict(evidence,transport="missing_warc_target")
        target=urlsplit(uri)
        expected=urlsplit(row["url"])
        if (target.hostname is None or expected.hostname is None
            or target.hostname.removeprefix("www.")!=expected.hostname.removeprefix("www.")
            or target.path.rstrip("/")!=expected.path.rstrip("/") or target.query!=expected.query):
            return dict(evidence,transport="target_url_mismatch")
        receipt=record_pages(row,body,uri)
        return dict(evidence,transport="response",warc_target=uri,body_sha256=sha256(body).hexdigest(),
                    **receipt)
    except HTTPError as e:
        if e.code in (403,429):stop.set()
        return dict(evidence,transport="http_error",http_status=e.code,error=str(e))
    except (OSError,URLError,ValueError) as e:
        return dict(evidence,transport="fetch_failed",error=str(e))

previous=set()
if a.out.exists():
    previous={key(r) for r in map(json.loads,a.out.open())}
unrequested=[rec for rec in best.values() if key(rec) not in previous]
print(len(best),"unique public candidate routes;",len(unrequested),"not attempted",flush=True)
if a.all_captures:
    versions=Counter()
    ranked=[]
    for rec in sorted(unrequested,key=lambda r:(int(r["length"]),r["capture_timestamp"]),reverse=True):
        ident=rec["expected_native_id"]
        if versions[ident]>=a.max_versions_per_id:
            continue
        ranked.append(rec)
        versions[ident]+=1
    rows=ranked[:a.limit]
else:
    rows=sorted(unrequested,key=lambda r:(int(r["length"]),r["capture_timestamp"]),reverse=True)[:a.limit]
with a.out.open("a") as out, ThreadPoolExecutor(max_workers=5) as pool:
    for start in range(0,len(rows),20):
        if stop.is_set():break
        for f in as_completed([pool.submit(get,r) for r in rows[start:start+20]]):
            row=f.result()
            if row["transport"]=="paused":continue
            print(json.dumps(row,ensure_ascii=False),file=out)
        out.flush()
        print(min(start+20,len(rows)),flush=True)
