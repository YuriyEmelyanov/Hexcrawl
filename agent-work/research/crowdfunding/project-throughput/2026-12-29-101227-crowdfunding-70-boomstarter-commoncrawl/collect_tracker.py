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

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("index",type=Path)
p.add_argument("out",type=Path)
p.add_argument("--tracker",action="store_true")
p.add_argument("--collection",action="append")
p.add_argument("--limit",type=int,default=80)
a=p.parse_args()
stop=Event()
pace=Lock()
last_request=0.0
project=re.compile(r"^/campaigns/([^/?#]{2,130})/?$")
digits=re.compile(r"^[0-9]+$")
warc_path=re.compile(r"^crawl-data/CC-MAIN-[0-9-]+/segments/[0-9.]+/warc/CC-MAIN-[0-9A-Za-z.-]+\.warc\.gz$")

best={}
for file in ([a.index] if a.index.is_file() else sorted(a.index.glob("*.ndjson"))):
    if a.collection and file.stem not in a.collection:
        continue
    with file.open() as handle:
        for record in map(json.loads,handle):
            loc=urlsplit(record["url"])
            m=(re.fullmatch(r"/project/(\d+)/?",loc.path) if a.tracker else project.fullmatch(loc.path))
            hosts={"thestartman.ru","www.thestartman.ru"} if a.tracker else {"planeta.ru","www.planeta.ru"}
            if loc.hostname not in hosts or not m or loc.query:
                continue
            if record.get("mime-detected",record.get("mime")) not in {"text/html","application/xhtml+xml"}:
                continue
            native=m[1].casefold()
            previous=best.get(native)
            if previous is None or record["capture_timestamp"]>previous["capture_timestamp"]:
                best[native]=record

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
        page=html.fromstring(body,parser=html.HTMLParser(encoding="UTF-8"))
        refresh=page.xpath('string(//meta[translate(@http-equiv,"REFSH","refsh")="refresh"]/@content)')
        page_title=page.xpath("normalize-space(string(//title[1]))")
        if refresh and page_title in ("", ".."):
            return dict(evidence,transport="archived_interstitial",body_sha256=sha256(body).hexdigest(),
                        observed_title=page_title)
        kv={key:page.xpath("string(//meta[@property=$k]/@content|//meta[@name=$k]/@content)",k=key)
            for key in ("og:title","og:description","description","article:published_time")}
        native_hints={}
        for node in page.xpath("//script"):
            s=node.text or ""
            for k,v in re.findall(r'["\'](projectId|campaignId|launchDate|startDate|dateStart|createdAt|startAt|project_id|campaign_id|start_date)["\']\s*:\s*["\']?([0-9T:Z+.-]{4,36})',s,re.I):
                native_hints.setdefault(k,[])
                if v not in native_hints[k] and len(native_hints[k])<12:native_hints[k].append(v)
        parts=[]
        for node in page.xpath("//p|//article//li|//main//li"):
            t=" ".join(" ".join(node.itertext()).split())
            if 25<len(t)<2200 and len(parts)<85:parts.append(t)
        author_offer={}
        if a.tracker:
            author_offer["campaign_links"]=sorted(set(node for node in page.xpath("//a/@href")
                if urlsplit(node).hostname in ("planeta.ru","www.planeta.ru") and project.fullmatch(urlsplit(node).path)))
            author_offer["other_campaign_host_count"]=sum(urlsplit(node).hostname in ("boomstarter.ru","www.boomstarter.ru") and "/projects/" in urlsplit(node).path for node in page.xpath("//a/@href"))
            author_offer["meta_name"]=page.xpath("normalize-space(string(//title[1]))")
            author_offer["funding_text_candidates"]=list(dict.fromkeys(" ".join(t.split()) for t in page.xpath("//text()")
                if len(t)<190 and re.search(r"руб\.|собран|собрал|спонсор|₽|% от цели",t,re.I)))[:18]
            for div in page.xpath('//div[h1 or h2 or h3]'):
                raw_text=" ".join(div.text_content().split())
                if (match:=re.fullmatch(r"([0-9 ]+(?:[,.][0-9]+)?) руб\. Собрано",raw_text,re.I)):
                    author_offer["collected_original_rub"]=match.group(1)
                    break
            main=page.xpath('//*[self::h2 or self::a][a or @href]')
            originals=[(node.get("href")," ".join(node.text_content().split())) for node in page.xpath("//a[@href]")]
            author_offer["original_titles"]=[t for href,t in originals if href in author_offer["campaign_links"] and t]
            author_offer["boomstarter_links"]=[{"url":href,"title":t} for href,t in originals if t and
                urlsplit(href).hostname in ("boomstarter.ru","www.boomstarter.ru") and
                re.fullmatch(r"/projects/[^/?#]+/[^/?#]+/?",urlsplit(href).path)]
            author_offer["archived_sponsors_candidates"]=[int(match[1].replace(" ","")) for div in page.xpath('//div[h1 or h2 or h3]')
                if (match:=re.fullmatch(r"([0-9 ]+) Спонсоров"," ".join(div.text_content().split()),re.I))]
            authors=page.xpath('//meta[@property="og:description"]/@content|//meta[@name="description"]/@content')
            card=page.xpath('//div[contains(concat(" ",normalize-space(@class)," ")," yellow ")][.//h2/a]')
            if len(card)==1:
                descriptions=card[0].xpath('.//div[@id="white" and @class="box top" and not(*)]/text()')
                author_offer["tracker_pitch"]=next((" ".join(v.split()) for v in descriptions if len(v.strip())>=16),None)
                assets=[(node.get("-style") or "") for node in card[0].iter()]
                author_offer["platform_asset_id_candidates"]=sorted({int(v) for asset in assets for v in
                    re.findall(r"https://boomstarter\.blob\.core\.windows\.net/boomstarter/uploads/project/photo/(\d+)/",asset)})
            for node in page.xpath('//div[./div/h1 and ./div[normalize-space(.)="Собрано"]]'):
                money=" ".join(node.xpath("normalize-space(./div/h1)").split())
                if (match:=re.fullmatch(r"([0-9 ]+(?:[,.][0-9]+)?) руб\.",money,re.I)):
                    author_offer["collected_original_rub"]=match.group(1)
            for node in page.xpath('//div[./div/h1 and ./div[normalize-space(.)="Спонсоров"]]'):
                count=" ".join(node.xpath("normalize-space(./div/h1)").split())
                if re.fullmatch(r"[0-9 ]+",count):
                    author_offer["archived_sponsors_candidates"].append(int(count.replace(" ","")))
        heading=" ".join(page.xpath("normalize-space(string(//h1[1]))").split())
        canon=page.xpath("string(//link[@rel='canonical']/@href)")
        return dict(evidence,transport="response",warc_target=uri,body_sha256=sha256(body).hexdigest(),
                    heading=heading,meta=kv,canonical=canon,field_candidates=native_hints,
                    paragraphs=list(dict.fromkeys(parts)),**author_offer)
    except HTTPError as e:
        if e.code in (403,429):stop.set()
        return dict(evidence,transport="http_error",http_status=e.code,error=str(e))
    except (OSError,URLError,ValueError) as e:
        return dict(evidence,transport="fetch_failed",error=str(e))

previous=set()
if a.out.exists():
    previous={r["url"] for r in map(json.loads,a.out.open())}
unrequested=[rec for rec in best.values() if rec["url"] not in previous]
print(len(best),"unique public candidate routes;",len(unrequested),"not attempted",flush=True)
rows=sorted(unrequested,key=lambda r:r["capture_timestamp"],reverse=True)[:a.limit]
with a.out.open("a") as out, ThreadPoolExecutor(max_workers=4) as pool:
    for start in range(0,len(rows),20):
        if stop.is_set():break
        for f in as_completed([pool.submit(get,r) for r in rows[start:start+20]]):
            row=f.result()
            if row["transport"]=="paused":continue
            print(json.dumps(row,ensure_ascii=False),file=out)
        out.flush()
        print(min(start+20,len(rows)),flush=True)
