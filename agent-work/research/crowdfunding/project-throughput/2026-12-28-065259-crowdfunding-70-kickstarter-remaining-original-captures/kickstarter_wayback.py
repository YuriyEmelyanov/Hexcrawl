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
        and re.fullmatch(r"/projects/[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+(?:/description)?/?",p.path)):
        return p.path.rstrip("/").removesuffix("/description")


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
    for path in sorted(root.glob("ks-description-cdx-*.json")):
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

def normalized_title(value):
    value=re.sub(r"\s*\((?:cancell?ed|suspended)\)\s*$","",value or "",flags=re.I)
    return "".join(ch for ch in value.casefold() if ch.isalnum())


def legacy_archive_metadata(page,item,final,stock):
    """Older publisher layouts use the project heading as their direct canonical anchor."""
    route=project_url(archive_url(final)[2])
    if route!=project_url(item["original_url"]):
        return None
    alternatives=[]
    for heading in page.xpath("//h1/a[@href]"):
        link=heading.get("href")
        ref=project_url(link) if not link.startswith("/") else project_url("https://www.kickstarter.com"+link)
        if ref==route and normalized_title(heading.text_content()):
            alternatives.append(clean(heading.text_content()))
    if len(set(alternatives))!=1 or not page.xpath('//*[@id="running-board" or @id="stats"]'):
        return None
    item_id=item.get("frame_native_id")
    record=stock.get(route)
    if not record or record["native_id"]!=item_id:
        return None
    original_title=alternatives[0]
    witnesses=record.get("inventory_witnesses",[])
    dates={w["launch_utc"][:10] for w in witnesses if w.get("launch_utc")}
    if len(dates)!=1:
        return None
    exact=next((w for w in witnesses if normalized_title(w["title"])==normalized_title(original_title)),None)
    if not exact:
        return None
    native_payload_ids=set()
    for klass in page.xpath("//body/@class"):
        native_payload_ids.update(int(n) for n in re.findall(r"\bProject(\d+)_cxt\b",klass))
    if native_payload_ids and native_payload_ids!={item_id}:
        return None
    date=exact["launch_utc"]
    try:
        date=datetime.fromisoformat(date).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        return None
    if not "2010-01-01"<=date<"2026-12-04" or re.sub(r"\D","",date)>archive_url(final)[1]:
        return None
    state=next(iter(page.xpath('//*[@data-project-state]/@data-project-state')),"published_campaign_layout")
    if state not in {"live","successful","failed","canceled","cancelled","suspended","purged","published_campaign_layout"}:
        return None
    pitch=next(iter(page.xpath('//meta[@property="og:description"]/@content')),"")
    fields={"canonical_url":record["canonical_url"],"native_id":item_id,"launch_utc":date,"launch_year":int(date[:4]),
            "title":original_title,"blurb":clean(pitch),"outcome_as_reported":state,
            "source_category":exact["source_category"],"native_id_and_date_witness":"exact_enriched_original_route_and_title_join",
            "identity_inventory_witness":exact}
    return fields


def read_capture(item,stock=None):
    locator=f"{ARCHIVE}/web/{item['capture']}id_/{item['original_url']}"
    if not archive_url(locator):
        return {"error":"nonpublic_capture_locator"}
    evidence={**item,"archive_url":locator}
    try:
        req=Request(locator,headers={"User-Agent":"Mozilla/5.0"})
        with build_opener(SafeArchivedRedirect()).open(req,timeout=12) as result:
            final=result.url
            if not archive_url(final) or project_url(archive_url(final)[2])!=project_url(item["original_url"]):
                return {**evidence,"error":"redirect_outside_public_archive_scope"}
            body=result.read(1500001)
        if len(body)>1500000:
            return {**evidence,"error":"page_exceeds_limit"}
        evidence.update(source_sha256=sha256(body).hexdigest(),
                        source_bytes=len(body),final_url=final)
        expected_digest = item.get("expected_capture_sha256")
        if expected_digest is not None and evidence["source_sha256"] != expected_digest:
            return {**evidence, "error": "original_capture_digest_changed"}
        page=html.fromstring(body,parser=html.HTMLParser(encoding="utf-8"))
        canonical=next((url for url in page.xpath('//link[@rel="canonical"]/@href') if project_url(url)),None)
        metadata=None
        if canonical and project_url(canonical)==project_url(archive_url(final)[2]):
            try:
                metadata=original_metadata(body.decode("utf-8","replace"))
            except ValueError:
                pass
        if metadata and metadata.get("id") and metadata.get("launched_at"):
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
            fields={"native_id":native,"launch_utc":launched,"launch_year":int(launched[:4]),
                    "canonical_url":canonical,"title":metadata["name"],"blurb":metadata.get("blurb") or "",
                    "outcome_as_reported":metadata.get("state"),"native_id_and_date_witness":"original_current_project",
                    "source_category":(metadata.get("category") or {}).get("slug")}
        else:
            fields=legacy_archive_metadata(page,item,final,stock or {})
            if fields is None:
                return {**evidence,"error":"unresolved_legacy_campaign_identity"}
        for n in page.xpath("//script|//style|//noscript"):
            n.drop_tree()
        story=max((clean(n.text_content()) for css in ("full-description","js-full-description")
                   for n in class_elements(page,css)),key=len,default="")
        if not story:
            nodes=page.xpath('//*[@id="story"]//*[@data-test-id="story-content"]')
            story=max((clean(n.text_content()) for n in nodes),key=len,default="")
        if not story:
            story=max((clean(n.text_content()) for n in page.xpath('//*[@id="about" and .//p]')),key=len,default="")
        rewards=[]
        for node in class_elements(page,"pledge__reward-description"):
            containers=node.xpath('ancestor::*[contains(concat(" ",normalize-space(@class)," ")," pledge__info ")][1]')
            title_nodes=class_elements(containers[0],"pledge__title") if containers else []
            title=clean(title_nodes[0].text_content()) if len(title_nodes)==1 else ""
            text=clean(node.text_content())
            rewards.append(f"{title}: {text}" if title else text)
        if not rewards:
            rewards=[clean(p.text_content()) for node in class_elements(page,"NS-projects-reward") for p in node.xpath(".//p")]
        if not rewards:
            rewards=[clean(p.text_content()) for node in class_elements(page,"reward") for p in node.xpath(".//p")]
        if expected_digest is not None and not story:
            return {**evidence, "error": "original_html_has_no_recoverable_description"}
        return {**evidence,**fields,"platform":"Kickstarter","story":story[:25000],"rewards":rewards[:100]}
    except (ValueError, KeyError, TypeError, OSError, EOFError, HTTPException, etree.LxmlError) as error:
        return {**evidence,"error":str(error)[:160]}


def retrieve(path,output,workers,stock_path=None,stop_at=None):
    stock={} if not stock_path else {project_url(r["canonical_url"]):r for r in map(json.loads,stock_path.open())}
    cutoff=datetime.fromisoformat(stop_at) if stop_at else None
    if cutoff and cutoff.tzinfo is None:
        raise ValueError("An explicit UTC offset is required for archive cutoff")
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
            if cutoff and datetime.now(timezone.utc)>=cutoff:
                break
            for future in as_completed([pool.submit(read_capture,r,stock) for r in pending[i:i+200]]):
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
    read.add_argument("--stock",type=Path)
    read.add_argument("--stop-at")
    args=cli.parse_args()
    if args.mode=="queue":
        queue(args.root,args.frame,args.output,args.sample,args.previous_attempts)
    else:
        retrieve(args.queue,args.output,args.workers,args.stock,args.stop_at)
