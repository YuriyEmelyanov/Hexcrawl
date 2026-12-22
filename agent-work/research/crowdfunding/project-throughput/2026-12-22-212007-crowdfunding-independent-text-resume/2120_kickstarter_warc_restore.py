"""Recover original Kickstarter campaign text from saved Common Crawl byte ranges."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import argparse
import gzip
import html as entities
import json
import re
import time

from lxml import html

WORK = Path(__file__).parent
PARENT = WORK.parent
CUTOFF = "2026-12-04"
HOST = "https://data.commoncrawl.org/"
REASON = "original_index_preview_unavailable_or_different_route"


def class_elements(document, name):
    return document.xpath('//*[contains(concat(" ", normalize-space(@class), " "), $name)]',
                          name=" " + name + " ")


def clean(value):
    return " ".join(value.split())


def route(value):
    parts = urlsplit(value)
    return parts.path.rstrip("/").removesuffix("/description")


def queue():
    known = set()
    for name in ("2016-xridge-closed.json", "1917-ks-current-native-ids.json",
                 "2016-existing-native-keys.json", "2016-affirmative-prior.json",
                 "r3-prior-run-decision-keys.json"):
        known.update(map(int, json.loads((WORK / name).read_text())))
    known.update(map(int, json.loads((PARENT / "run072443-known-closed-ks.json").read_text())))
    known.update(int(row["native_id"]) for row in json.loads(
        (WORK / "stage2016-technology-queue.json").read_text()))
    records = defaultdict(list)
    for name in ("extra_warc", "recent_warc"):
        cursor = PARENT / ("run072443-" + name + "-pending-cursor.json")
        by_reason = json.loads(cursor.read_text())["by_reason"]
        pending = set(by_reason[REASON]) - known
        for position, row in enumerate(json.loads((PARENT / (name + ".json")).read_text())):
            native_id, year, project_route, loc = row
            if native_id in pending and 2010 <= year <= 2018 and loc.get("filename"):
                records[native_id].append((year, name, position, native_id, project_route, loc))
    result = []
    for versions in records.values():
        if len({(r[0], r[4]) for r in versions}) == 1:
            result.append(min(versions, key=lambda x: (x[5]["timestamp"], x[1], x[2])))
    return sorted(result, key=lambda x: (x[0], x[3]))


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
        if not split or not http.startswith(b"HTTP/1.1 200") or headers.get(b"WARC-Type") != b"response":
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
        rewards = [x[:1000] for x in rewards if len(x) >= 20]
        output["source_locator"].update({"warc_record_id": headers.get(b"WARC-Record-ID", b"").decode(),
                                         "payload_digest": headers.get(b"WARC-Payload-Digest", b"").decode()})
        return {**output, "platform": "Kickstarter", "launch_utc": stamp, "launch_year": year,
                "canonical_url": canonical[0], "title": metadata["name"], "blurb": metadata.get("blurb") or "",
                "outcome_as_reported": metadata.get("state"), "story": story[:25000], "rewards": rewards,
                "source_category": (metadata.get("category") or {}).get("slug"),
                "capture_body_kind": "story_and_rewards" if len(story) >= 100 else "rewards_or_creator_pitch"}
    except (ValueError, KeyError, TypeError, OSError, EOFError) as exc:
        return {**output, "reason": str(exc)[:180], "error_type": type(exc).__name__}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("start", type=int)
    parser.add_argument("end", type=int)
    parser.add_argument("--workers", type=int, default=10)
    parser.add_argument("--queue-only", action="store_true")
    args = parser.parse_args()
    rows = queue()
    path = WORK / "r3-warc-queue.json"
    if path.exists() and json.loads(path.read_text()) != json.loads(json.dumps(rows)):
        raise ValueError("Saved queue changed")
    path.write_text(json.dumps(rows, ensure_ascii=False))
    print("queue", len(rows), flush=True)
    if args.queue_only:
        return
    with (WORK / f"r3-warc-{args.start:05d}-{args.end:05d}.jsonl").open("w") as out:
        targets = enumerate(rows[args.start:args.end], args.start)
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            for row in pool.map(extract, targets):
                print(json.dumps(row, ensure_ascii=False), file=out, flush=True)


if __name__ == "__main__":
    main()
