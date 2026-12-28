"""Measure whether archived Planeta campaign pages carry native launch evidence."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
from hashlib import sha256
import json
from pathlib import Path
import random

from commoncrawl_index_ranges import read_range


def capture(row, output):
    url = "https://data.commoncrawl.org/" + row["filename"]
    begin = int(row["offset"])
    length = int(row["length"])
    try:
        raw, _ = read_range(url, begin, begin + length - 1)
        whead, _, message = gzip.decompress(raw).partition(b"\r\n\r\n")
        http, _, data = message.partition(b"\r\n\r\n")
        if data[:2] == b"\x1f\x8b":
            data = gzip.decompress(data)
        if b"WARC-Type: response" not in whead or b" 200 " not in http.splitlines()[0]:
            return {**row, "error": "non_original_http_response"}
        digest = sha256(data).hexdigest()
        (output / (digest + ".html")).write_bytes(data)
        return {**row, "source_url": url, "content_sha256": digest, "body_bytes": len(data)}
    except (OSError, RuntimeError, EOFError, IndexError, ValueError) as error:
        return {**row,"error": str(error)}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("index", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--count", type=int, default=64)
    args = cli.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    by_route = {}
    for path in sorted(args.index.glob("*-captures.ndjson")):
        for record in map(json.loads, path.open()):
            by_route[record["route"]] = record
    rows = sorted(by_route.values(), key=lambda row: row["route"])
    rng = random.Random(333)
    expected = rng.sample(rows, min(len(rows), args.count))
    with ThreadPoolExecutor(max_workers=6) as pool, (args.output / "archive-attempts.ndjson").open("w") as stream:
        for result in pool.map(lambda row: capture(row, args.output), expected):
            print(json.dumps(result, ensure_ascii=False), file=stream, flush=True)
