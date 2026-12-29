"""Read public publisher references preserved with the exact native frontier."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html import unescape
import json
from pathlib import Path
import re
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from lxml import html

root = Path(__file__).parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--kickstarter", action="store_true")
args = parser.parse_args()
source = "canonical_url" if args.kickstarter else "publisher_link"
output = root / ("campaign-rewards.ndjson" if args.kickstarter else "publisher-originals.ndjson")
rows = [r for l in (root / "queue.ndjson").open() if (r := json.loads(l)).get(source) and not r["hold_reason"]]
previous = {json.loads(l)["native_id"] for l in output.open()} if output.exists() else set()
rows = [r for r in rows if r["native_id"] not in previous]
hosts = {urlsplit(r[source]).hostname for r in rows}
hosts |= {host.removeprefix("www.") for host in hosts}
hosts |= {"www." + host for host in hosts}

class PublicRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, message, headers, new_url):
        target = urlsplit(new_url)
        if target.hostname not in hosts or target.scheme != "https" or target.username or target.password:
            raise ValueError("redirect outside the public source hosts")
        return super().redirect_request(req, fp, code, message, headers, new_url)

gates = defaultdict(lambda: threading.Semaphore(4 if args.kickstarter else 2))
pace = defaultdict(threading.Lock)
last = defaultdict(float)
paused = set()

def fetch(row):
    u = urlsplit(row[source])
    path = u.path.rstrip("/") + ("/description" if args.kickstarter else "")
    url = urlunsplit(("https", u.netloc, path, "", ""))
    result = {"native_id": row["native_id"], "title": row["title"], "source_url": url}
    if u.username or u.password or u.hostname not in hosts:
        return dict(result, error="public locator rejected")
    host = u.hostname.removeprefix("www.")
    with gates[host]:
        if host in paused:
            return dict(result, error="host paused after an access restriction")
        with pace[host]:
            time.sleep(max(0, last[host] + .55 - time.monotonic()))
            last[host] = time.monotonic()
        if host in paused:
            return dict(result, error="host paused after an access restriction")
        try:
            req = Request(url, headers={"Accept": "text/html", "User-Agent": "HexCrawlResearch/1.0"})
            with build_opener(PublicRedirects()).open(req, timeout=7) as response:
                raw = response.read(2_000_000)
                final = response.url
                status = response.status
        except HTTPError as e:
            if e.code in (403, 429):
                paused.add(host)
            return dict(result, error=str(e), http_status=e.code, retry_after=e.headers.get("Retry-After"))
        except (URLError, OSError, ValueError) as e:
            return dict(result, error=str(e))
    try:
        doc = html.fromstring(raw, parser=html.HTMLParser(encoding="utf-8"))
        heading = " ".join(doc.xpath("normalize-space(string(//h1[1]))").split())
        metas = {key: doc.xpath("string(//meta[@property=$k]/@content | //meta[@name=$k]/@content)", k=key)
                 for key in ("og:title", "og:description", "description")}
        owner_blocks = doc.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," full-description ")]')
        dialogue = owner_blocks[0].xpath(".//p | .//li") if owner_blocks else []
        paragraphs = list(dict.fromkeys(" ".join(" ".join(el.itertext()).split())
                                        for el in (dialogue or doc.xpath("//main//p | //article//p | //*[@itemprop='description']//p | //p"))))
    except (ValueError, TypeError) as e:
        return dict(result, error=str(e), http_status=status)
    current = {}
    if args.kickstarter:
        for element in doc.xpath("//script"):
            script = element.text or ""
            match = re.search(r'window\.current_project\s*=\s*("(?:[^"\\]|\\.)*")',script)
            if not match:
                continue
            try:
                payload = json.loads(unescape(json.loads(match.group(1))))
            except (TypeError, ValueError):
                continue
            current = {
                "page_native_id": payload.get("id"), "page_name": payload.get("name"),
                "launched_at_unix": payload.get("launched_at"), "page_blurb": payload.get("blurb"),
                "page_backers_count": payload.get("backers_count"), "page_state": payload.get("state"),
                "rewards": [{"id": item.get("id"), "description": (item.get("description") or "")[:1200]}
                            for item in (payload.get("rewards") or []) if item.get("id") and item.get("description")],
            }
            break
    return dict(result, final_url=final, http_status=status, source_sha256=sha256(raw).hexdigest(),
                heading=heading, meta=metas, author_section_found=bool(owner_blocks),**current, paragraphs=[p[:900] for p in paragraphs if 15<len(p)<3500][:55])

with output.open("a", encoding="utf-8") as file, ThreadPoolExecutor(max_workers=10) as pool:
    for row in pool.map(fetch, rows):
        print(json.dumps(row, ensure_ascii=False), file=file, flush=True)
