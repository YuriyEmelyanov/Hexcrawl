"""Recover original descriptions from matched, public Boomstarter campaign pages."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from native_archive import record_pages, route

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("queue", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--limit", type=int)
args = parser.parse_args()
previous = set()
if args.output.exists():
    previous = {json.loads(line)["expected_native_id"] for line in args.output.open()}
queue = [r for line in args.queue.open() if (r := json.loads(line))["native_id"] not in previous]
queue = queue[:args.limit]
lock = threading.Lock()
wind_down = threading.Event()
next_request = 0.0


def fetch(row):
    global next_request
    with lock:
        if wind_down.is_set():
            return None
        time.sleep(max(0, next_request - time.monotonic()))
        next_request = time.monotonic() + 0.7
    url = row["canonical_url"]
    frame = {"expected_native_id": row["native_id"], "expected_canonical_url": url,
             "archive_url": url, "route": row["route"], "capture": row["capture"],
             "source_kind": "public_current_original"}
    if route(url) != row["route"]:
        return dict(frame, status="invalid_source_route")
    try:
        request = Request(url, headers={"User-Agent": "HexCrawlResearch/1.0", "Accept": "text/html"})
        with urlopen(request, timeout=9) as response:
            final = response.url
            host = urlsplit(final).hostname
            if host not in ("www.boomstarter.ru", "boomstarter.ru"):
                return dict(frame, status="unexpected_current_redirect")
            raw = response.read(2_000_000)
        record = record_pages(row, raw, final)
    except HTTPError as e:
        if e.code in (403, 429):
            wind_down.set()
        return dict(frame, status="retrieval_failed", observed_error=str(e), http_status=e.code,
                    retry_after=e.headers.get("Retry-After"))
    except (URLError, TimeoutError, ValueError) as e:
        return dict(frame, status="retrieval_failed", observed_error=str(e))
    return dict(frame, **record, source_sha256=sha256(raw).hexdigest(),
                source_bytes_examined=len(raw), http_status=200)


if __name__ == "__main__":
    with args.output.open("a", encoding="utf-8") as file, ThreadPoolExecutor(max_workers=3) as pool:
        for index in range(0, len(queue), 24):
            for result in pool.map(fetch, queue[index:index+24]):
                if result is not None:
                    print(json.dumps(result, ensure_ascii=False), file=file, flush=True)
            if wind_down.is_set():
                break
