"""Read public creator-selected product metadata from stocked campaign sources."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from hashlib import sha256
from html.parser import HTMLParser
import gzip
from http.client import HTTPException
import json
from pathlib import Path
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

EXCLUDED = {
    "instagram.com", "x.com", "twitter.com", "facebook.com", "tiktok.com", "discord.gg",
    "youtube.com", "youtu.be", "forms.gle", "docs.google.com",
}

def permitted(url):
    try:
        split=urllib.parse.urlsplit(url)
        host=(split.hostname or "").lower().removeprefix("www.")
        return (not re.search(r"[\x00-\x20\x7f]", url) and split.scheme in ("https","http") and split.port in (None,80,443)
                and not (split.username or split.password) and re.fullmatch(r"[a-z0-9.-]+\.[a-z][a-z]+",host)
                and not host.endswith((".local",".internal",".arpa",".test",".invalid"))
                and host not in EXCLUDED
                and not re.search(r"/(?:checkout|cart|login|account|newsletter|signup|register)(?:/|$)",split.path,re.I))
    except ValueError:
        return False

class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,r,fp,code,msg,headers,new):
        if not permitted(new):
            raise ValueError("redirect_outside_public_product_metadata")
        return super().redirect_request(r,fp,code,msg,headers,new)

class Meta(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.fields={}
        self.headings=[]
        self.schema=[]
        self.active=""
        self.chunks=[]
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if tag=="meta":
            key=(attrs.get("property") or attrs.get("name") or attrs.get("itemprop") or "").lower()
            value=attrs.get("content") or ""
            if key in {"og:title","og:description","og:type","description","twitter:title","twitter:description","product:category","title"} and value:
                self.fields.setdefault(key,value[:1100])
        if tag in {"title","h1"} or (tag=="script" and attrs.get("type")=="application/ld+json"):
            self.active=tag
            self.chunks=[]
    def handle_endtag(self,tag):
        if self.active!=tag:
            return
        body="".join(self.chunks).strip()
        self.active=""
        if tag=="script":
            try:
                self.walk(json.loads(body))
            except (ValueError,TypeError):
                return
        elif body:
            self.headings.append({"tag":tag,"value":" ".join(body.split())[:400]})
    def handle_data(self,data):
        if self.active:
            self.chunks.append(data)
    def walk(self,obj):
        if isinstance(obj,list):
            for item in obj:
                self.walk(item)
            return
        if not isinstance(obj,dict):
            return
        item_type=obj.get("@type")
        if item_type:
            self.schema.append({key:(obj[key][:1100] if isinstance(obj[key],str) else obj[key])
                                for key in ("@type","name","description","category","url")
                                if isinstance(obj.get(key),str)})
        if obj.get("@graph"):
            self.walk(obj["@graph"])

def fetch(url):
    if not permitted(url):
        return {"source_url":url,"status":"ineligible_public_product_locator"}
    try:
        opener=urllib.request.build_opener(Redirect())
        req=urllib.request.Request(url,headers={"Accept":"text/html,application/xhtml+xml","User-Agent":"Mozilla/5.0"})
        with opener.open(req,timeout=8) as r:
            typ=r.headers.get_content_type()
            if typ not in ("text/html","application/xhtml+xml"):
                return {"source_url":url,"status":"non_html","media_type":typ}
            body=r.read(1400000)
            codec=r.headers.get_content_charset() or "utf-8"
            try:
                page=body.decode(codec,errors="replace")
            except LookupError:
                page=body.decode("utf-8",errors="replace")
            parser=Meta()
            parser.feed(page)
            return {"source_url":url,"final_url":r.url,"status":"read","http":r.status,
                    "headings":parser.headings[:8],"fields":parser.fields,"schema":parser.schema[:15],
                    "read_bytes":len(body),"head_and_page_prefix_sha256":sha256(body).hexdigest()}
    except urllib.error.HTTPError as error:
        return {"source_url":url,"status":"http_error","http":error.code}
    except (OSError,ValueError,UnicodeError,HTTPException,AssertionError) as error:
        return {"source_url":url,"status":"transport_error","error":str(error)[:240]}

if __name__=="__main__":
    queue,out=map(Path,sys.argv[1:])
    urls=dict.fromkeys(r["publisher_link"] for r in map(json.loads,gzip.open(queue,"rt")))
    counts=Counter()
    ledger_path=out/"creator-pages.ndjson"
    prior = list(map(json.loads,ledger_path.open())) if ledger_path.exists() else []
    completed = {r["source_url"] for r in prior}
    for record in prior:
        counts[record["status"]]+=1
        if "http" in record:
            counts["http_"+str(record["http"])]+=1
    pending = (url for url in urls if url not in completed)
    with ThreadPoolExecutor(max_workers=44) as pool, ledger_path.open("a") as ledger:
        for task in as_completed([pool.submit(fetch,url) for url in pending]):
            record=task.result()
            counts[record["status"]]+=1
            if "http" in record:
                counts["http_"+str(record["http"])]+=1
            print(json.dumps(record,ensure_ascii=False),file=ledger,flush=True)
    (out/"creator-fetch-audit.json").write_text(json.dumps(counts,indent=2)+"\n")
