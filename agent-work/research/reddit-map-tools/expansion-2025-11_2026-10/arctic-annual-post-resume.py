import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
from threading import Event
from time import monotonic
from urllib.parse import urlencode


def epoch(y, m):
    return int(datetime(y, m, 1, tzinfo=timezone.utc).timestamp())


def fetch(params):
    url = "https://arctic-shift.photon-reddit.com/api/posts/search?" + urlencode(params)
    process = subprocess.run(
        ["curl", "-sS", "--max-time", "21", "-w", "\n%{http_code}", url],
        text=True, encoding="utf-8", errors="replace", capture_output=True,
    )
    body, _, status = process.stdout.rpartition("\n")
    if process.returncode:
        return None, status, process.stderr.strip()
    try:
        result = json.loads(body)
    except ValueError:
        return None, status, body.strip()[:240]
    if status != "200" or not isinstance(result.get("data"), list):
        return None, status, result.get("error") or body.strip()[:240]
    return result["data"], status, None


def scan(shard):
    lo, hi = shard
    month = datetime.fromtimestamp(lo, timezone.utc).strftime("%Y-%m")
    cache = root / f"{month}.ndjson"
    logs = root / f"{month}-coverage.ndjson"
    after = lo - 1
    done = False
    seen = set()
    if month in previous:
        earlier = previous[month]["pages"]
        if earlier:
            last = earlier[-1]
            after = int(datetime.fromisoformat(last["next_after_utc"]).timestamp())
            seen.update(last.get("resumption_overlap_ids", []))
            done = last["complete"]
    if cache.exists():
        for line in cache.read_text().splitlines():
            page = json.loads(line)
            after = page["next_after"]
            seen.update(row["id"] for row in page["rows"])
            done = page["complete"]
    if done:
        return
    span = 7 * 86400
    with cache.open("a") as pages, logs.open("a") as events:
        while monotonic() < deadline and not paused.is_set():
            stop = min(hi, after + 1 + span)
            rows, status, error = None, "000", "budget deadline"
            for window in (span, 2 * 86400, 18 * 3600):
                if window > span or monotonic() >= deadline:
                    break
                stop = min(hi, after + 1 + window)
                rows, status, error = fetch(dict(
                    subreddit=args.subreddit, after=after, before=stop, limit="auto",
                    sort="asc", fields="id,author,created_utc,title,selftext,url,num_comments",
                ))
                if not error or status not in ("422", "000") or stop - after <= 18*3600+1:
                    break
            if monotonic() >= deadline and error:
                return
            if error is not None:
                if status == "429" or error == "Too many requests":
                    paused.set()
                events.write(json.dumps(dict(after=after, before=stop, status=status, error=error))+"\n")
                print(month, after, status, error, flush=True)
                return
            fresh = [row for row in rows if lo <= row["created_utc"] < hi and row["id"] not in seen]
            seen.update(row["id"] for row in fresh)
            exhausted = len(rows) < 100
            complete = exhausted and stop == hi
            if not exhausted:
                # Keep the last second in scope so ties cannot be skipped.
                next_after = max(row["created_utc"] for row in rows) - 1
                if next_after <= after:
                    events.write(json.dumps(dict(after=after, before=hi, status=status, error="cursor made no progress"))+"\n")
                    return
            else:
                next_after = stop - 1
            page = dict(after=after, before=stop, next_after=next_after, complete=complete, rows=fresh)
            pages.write(json.dumps(page, ensure_ascii=False)+"\n")
            pages.flush()
            if complete:
                print(month, len(seen), "complete", flush=True)
                return
            after = next_after


parser = argparse.ArgumentParser()
parser.add_argument("subreddit")
parser.add_argument("cache", type=Path)
parser.add_argument("--seconds", type=int, default=250)
parser.add_argument("--workers", type=int, default=2)
parser.add_argument("--prior-report", type=Path)
args = parser.parse_args()
root = args.cache
root.mkdir(exist_ok=True)
previous = json.loads(args.prior_report.read_text())["post_index_months"] if args.prior_report else {}
deadline = monotonic() + args.seconds
paused = Event()
months = [epoch(2025, 11), epoch(2025, 12), *(epoch(2026, m) for m in range(1, 12))]
with ThreadPoolExecutor(max_workers=args.workers) as workers:
    list(workers.map(scan, zip(months, months[1:])))
