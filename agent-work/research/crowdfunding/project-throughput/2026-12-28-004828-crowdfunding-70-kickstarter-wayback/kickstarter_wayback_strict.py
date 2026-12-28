"""Read original public Kickstarter captures and independently verify campaign identity."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from hashlib import sha256
from http.client import HTTPException
from pathlib import Path
import argparse
import gzip
import json
import random
import re
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

from lxml import html, etree
from warc_restore import class_elements, clean, original_metadata


ALLOWED_HOSTS={"kickstarter.com","www.kickstarter.com"}
ARCHIVE="https://web.archive.org"
CAPTURE=re.compile(r"^/web/(\d{14})(?:id_)?/(https?://.+)$")


def project_url(url):
    p=urlsplit(url)
    if (p.hostname in ALLOWED_HOSTS and p.scheme in {"http","https"} and not
        (p.query or p.fragment or p.username or p.password or p.port)
        and re.fullmatch(r"/projects/[^/?#]+/[^/?#]+/?",p.path)):
        return p.path.rstrip("/")


def archive_url(url):
    p=urlsplit(url)
    if p.scheme!="https" or p.hostname!="web.archive.org" or (
        p.query or p.fragment or p.username or p.password or p.port
    ):
        return None
    match=CAPTURE.fullmatch(p.path)
    if match and project_url(match[2]):
        return match


class SafeArchivedRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, message, headers, newurl):
        if not archive_url(newurl):
            raise ValueError(f"redirect_outside_public_archive_scope_http_{code}")
        return super().redirect_request(req,fp,code,message,headers,newurl)


def index_rows(path):
    # The CDX JSON stream emits each capture on its own line. A timed-out stream
    # supplies only its complete individual records and cannot prove exhaustiveness.
    for line in path.open():
        try:
            row=json.loads(line.strip().rstrip(","))
        except json.JSONDecodeError:
            continue
        if not isinstance(row,list) or len(row)!=7:
            continue
        _,stamp,original,_,status,digest,_=row
        if status=="200" and re.fullmatch(r"\d{14}",stamp) and project_url(original):
            yield dict(capture=stamp,original_url=original,cdx_digest=digest,index_file=path.name)


def route_index(frame):
    known={}
    excluded=set()
    for line in frame.open():
        row=json.loads(line)
        route=project_url(row["canonical_url"])
        if route:
            known.setdefault(route,set()).add(row["native_id"])
            if row.get("previously_credited"):
                excluded.add(route)
    excluded.update(route for route, ids in known.items() if len(ids)!=1)
    return known,excluded


def queue(root, frame, output, sample, previous_attempts=None):
    seen=set()
    rows={}
    known_by_route,excluded=route_index(frame)
    if previous_attempts:
        with previous_attempts.open() as source:
            seen.update((r["capture"],r["original_url"]) for r in map(json.loads,source))
    for path in sorted(root.glob("ks-cdx-*.json")):
        for record in index_rows(path):
            original=record["original_url"]
            route=project_url(original)
            if (record["capture"],original) in seen or route in rows or route in excluded:
                continue
            ids=known_by_route.get(route,set())
            rows[route]={**record,"frame_native_id":next(iter(ids)) if len(ids)==1 else None}
    matched=[r for r in rows.values() if r["frame_native_id"] is not None]
    unknown=[r for r in rows.values() if r["frame_native_id"] is None]
    rank=lambda r:(r["capture"] >= "20190101000000",r["capture"],r["original_url"])
    if sample:
        rng=random.Random(92157)
        selected=rng.sample(matched,min(sample,len(matched)))+rng.sample(unknown,min(sample,len(unknown)))
    else:
        selected=sorted(matched,key=rank)+sorted(unknown,key=rank)
    with output.open("w") as w:
        for row in selected:
            print(json.dumps(row),file=w)
    print(json.dumps({"unique_public_routes":len(rows),"guarded_frame_routes":len(matched),
                      "unmatched_routes":len(unknown),"excluded_precredited_or_conflicting_routes":len(excluded),
                      "selected":len(selected)}))

def read_capture(item):
    locator=f"{ARCHIVE}/web/{item['capture']}id_/{item['original_url']}"
    if not archive_url(locator):
        return {"error":"nonpublic_capture_locator"}
    evidence={**item,"archive_url":locator}
    try:
        req=Request(locator,headers={"User-Agent":"Mozilla/5.0"})
        with build_opener(SafeArchivedRedirect()).open(req,timeout=12) as result:
            final=result.url
            if not archive_url(final):
                return {**evidence,"error":"redirect_outside_public_archive_scope"}
            body=result.read(1500001)
        if len(body)>1500000:
            return {**evidence,"error":"page_exceeds_limit"}
        evidence.update(source_sha256=sha256(body).hexdigest(),
                        source_bytes=len(body),final_url=final)
        page=html.fromstring(body,parser=html.HTMLParser(encoding="utf-8"))
        canonical=next((url for url in page.xpath('//link[@rel="canonical"]/@href') if project_url(url)),None)
        if not canonical or project_url(canonical)!=project_url(archive_url(final)[2]):
            return {**evidence,"error":"canonical_or_original_redirect_mismatch"}
        metadata=original_metadata(body.decode("utf-8","replace"))
        native=int(metadata["id"])
        if item["frame_native_id"] not in (None,native):
            return {**evidence,"error":"native_id_conflict"}
        launched=datetime.fromtimestamp(int(metadata["launched_at"]),timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if not "2010-01-01"<=launched<"2026-12-04":
            return {**evidence,"error":"outside_approved_launch_interval"}
        if metadata.get("state") not in {"live","successful","failed","canceled","cancelled","suspended","purged"}:
            return {**evidence,"error":"native_record_lacks_published_state"}
        if re.sub(r"\D","",launched)>archive_url(final)[1]:
            return {**evidence,"error":"capture_predates_native_launch"}
        for n in page.xpath("//script|//style|//noscript"):
            n.drop_tree()
        story=max((clean(n.text_content()) for n in class_elements(page,"full-description")),key=len,default="")
        rewards=[clean(n.text_content()) for n in class_elements(page,"pledge__reward-description")]
        if not rewards:
            rewards=[clean(p.text_content()) for item in class_elements(page,"NS-projects-reward") for p in item.xpath(".//p")]
        return {**evidence,"platform":"Kickstarter","native_id":native,"launch_utc":launched,"launch_year":int(launched[:4]),
                "canonical_url":canonical,"title":metadata["name"],"blurb":metadata.get("blurb") or "",
                "outcome_as_reported":metadata.get("state"),"story":story[:25000],"rewards":rewards[:100],
                "source_category":(metadata.get("category") or {}).get("slug")}
    except (ValueError, KeyError, TypeError, OSError, EOFError, HTTPException, etree.LxmlError) as error:
        return {**evidence,"error":str(error)[:160]}


def retrieve(path,output,workers):
    done=set()
    if output.exists():
        with output.open() as file:
            for line in file:
                if not line.endswith("\n"):
                    raise ValueError("Restore the complete retrieval rows before retrying")
                result=json.loads(line)
                done.add((result["capture"],result["original_url"]))
    pending=[r for r in map(json.loads,path.open()) if (r["capture"],r["original_url"]) not in done]
    stats=Counter()
    with output.open("a") as out, ThreadPoolExecutor(max_workers=workers) as pool:
        for i in range(0,len(pending),200):
            for future in as_completed([pool.submit(read_capture,r) for r in pending[i:i+200]]):
                row=future.result()
                stats[row.get("error","native_available")]+=1
                print(json.dumps(row,ensure_ascii=False),file=out,flush=True)
    print(json.dumps(stats))


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    modes=cli.add_subparsers(dest="mode",required=True)
    select=modes.add_parser("queue")
    select.add_argument("root",type=Path)
    select.add_argument("frame",type=Path)
    select.add_argument("output",type=Path)
    select.add_argument("--sample",type=int,default=0)
    select.add_argument("--previous-attempts",type=Path)
    read=modes.add_parser("retrieve")
    read.add_argument("queue",type=Path)
    read.add_argument("output",type=Path)
    read.add_argument("--workers",type=int,default=18)
    args=cli.parse_args()
    if args.mode=="queue":
        queue(args.root,args.frame,args.output,args.sample,args.previous_attempts)
    else:
        retrieve(args.queue,args.output,args.workers)
