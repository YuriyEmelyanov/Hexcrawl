"""Read the published byte ranges and validate the captured Kickstarter identity."""
from datetime import datetime, timezone
import gzip
import html as entities
import json
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from lxml import html

HOST = "https://data.commoncrawl.org/"
CUTOFF = "2026-12-04"

def class_elements(document, name):
    return document.xpath('//*[contains(concat(" ", normalize-space(@class), " "), $name)]',
                          name=" " + name + " ")


def clean(value):
    return " ".join(value.split())


def route(value):
    parts = urlsplit(value)
    return parts.path.rstrip("/").removesuffix("/description")


def original_metadata(text):
    match = re.search(r'window\.current_project\s*=\s*["\']?\s*({)', text)
    if not match:
        raise ValueError("missing_fixed_project_metadata")
    encoded = entities.unescape(text[match.start(1):])
    decoder = json.JSONDecoder()
    try:
        metadata, _ = decoder.raw_decode(encoded)
    except json.JSONDecodeError:
        fixed = re.sub(r'\\{2,}(?=")', lambda _: chr(92), encoded)
        metadata, _ = decoder.raw_decode(fixed)
    return metadata


def extract(task):
    index, (year, collection, position, expected_id, expected_route, loc) = task
    fname, off, size = loc["filename"], int(loc["offset"]), int(loc["length"])
    output = {"index": index, "native_id": expected_id, "archive_label_year": year,
              "archive_plan": collection, "archive_plan_position": position,
              "source_url": HOST + fname,
              "source_locator": {"offset": off, "length": size,
                                 "capture_timestamp": loc["timestamp"]}}
    if not fname.startswith("crawl-data/CC-MAIN-") or not fname.endswith(".warc.gz") or size > 2000000:
        return {**output, "reason": "unrecognized_or_oversized_saved_range"}
    req = Request(HOST + fname, headers={"Range": f"bytes={off}-{off+size-1}",
                                         "User-Agent": "HexCrawlHistoricalResearch/1.0"})
    try:
        for retry in range(2):
            try:
                with urlopen(req, timeout=16) as response:
                    if response.status != 206 or not (response.headers.get("Content-Range") or "").startswith(
                            f"bytes {off}-{off+size-1}/"):
                        return {**output, "reason": "wrong_http_range", "http_code": response.status}
                    zipped = response.read(size+1)
                break
            except HTTPError as exc:
                if exc.code not in {429, 500, 502, 503, 504} or retry:
                    return {**output, "reason": "archive_http_error", "http_code": exc.code}
                time.sleep(2)
            except (TimeoutError, URLError):
                if retry:
                    raise
                time.sleep(2)
        if len(zipped) != size:
            return {**output, "reason": "truncated_warc_range"}
        raw = gzip.decompress(zipped)
        warc, split, remainder = raw.partition(b"\r\n\r\n")
        http, _, data = remainder.partition(b"\r\n\r\n")
        headers = dict(line.split(b": ", 1) for line in warc.splitlines()[1:] if b": " in line)
        found_route = route(headers.get(b"WARC-Target-URI", b"").decode().strip("<>"))
        stamp = re.sub(r"\D", "", headers.get(b"WARC-Date", b"").decode())
        payload_len = int(headers.get(b"Content-Length", b"0"))
        archived_status = http.split(b"\r\n", 1)[0]
        if not split or not re.fullmatch(rb"HTTP/(?:1\.[01]|2(?:\.0)?) 200(?: .*)?", archived_status) or headers.get(b"WARC-Type") != b"response":
            return {**output, "reason": "not_original_http_200_response"}
        if found_route != expected_route or len(remainder) < payload_len or stamp != loc["timestamp"]:
            return {**output, "reason": "archived_route_or_capture_mismatch"}
        data = remainder[:payload_len].partition(b"\r\n\r\n")[2]
        text = data.decode("utf-8", "replace")
        metadata = original_metadata(text)
        if int(metadata.get("id", -1)) != expected_id:
            return {**output, "reason": "native_campaign_id_mismatch"}
        stamp = datetime.fromtimestamp(int(metadata["launched_at"]), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if not "2010-01-01" <= stamp < CUTOFF or int(stamp[:4]) != year:
            return {**output, "reason": "original_launch_date_outside_queue_scope", "launch_utc": stamp}
        page = html.fromstring(data, parser=html.HTMLParser(encoding="utf-8"))
        canonical = page.xpath('//link[@rel="canonical"]/@href')
        if not canonical or route(canonical[0]) != expected_route:
            return {**output, "reason": "canonical_campaign_route_mismatch"}
        for n in page.xpath("//script|//style|//noscript"):
            n.drop_tree()
        story = max((clean(n.text_content()) for n in class_elements(page, "full-description")), key=len, default="")
        rewards = list(dict.fromkeys(clean(n.text_content()) for n in
                                     class_elements(page, "pledge__reward-description")))
        markup = "pledge__reward-description"
        if not rewards:
            legacy = class_elements(page, "NS-projects-reward")
            rewards = [clean(p.text_content()) for item in legacy
                       for p in item.xpath('.//p[not(contains(@class,"backers"))]')]
            markup = "NS-projects-reward" if rewards else None
        rewards = [value[:1000] for value in dict.fromkeys(rewards) if len(value) >= 20]
        output["source_locator"].update({"warc_record_id": headers.get(b"WARC-Record-ID", b"").decode(),
                                         "payload_digest": headers.get(b"WARC-Payload-Digest", b"").decode()})
        return {**output, "platform": "Kickstarter", "launch_utc": stamp, "launch_year": year,
                "canonical_url": canonical[0], "title": metadata["name"], "blurb": metadata.get("blurb") or "",
                "outcome_as_reported": metadata.get("state"), "story": story[:25000], "rewards": rewards,
                "reward_markup": markup,
                "source_category": (metadata.get("category") or {}).get("slug"),
                "capture_body_kind": "story_and_rewards" if len(story) >= 100 else "rewards_or_creator_pitch"}
    except (ValueError, KeyError, TypeError, OSError, EOFError) as exc:
        return {**output, "reason": str(exc)[:180], "error_type": type(exc).__name__}


