import argparse
import concurrent.futures
import datetime
import hashlib
import json
import pathlib
import subprocess
import time
import urllib.parse

parser = argparse.ArgumentParser()
parser.add_argument("plan", type=pathlib.Path)
parser.add_argument("output", type=pathlib.Path)
parser.add_argument("--workers", type=int, default=4)
parser.add_argument("--batch", type=int, default=120)
args = parser.parse_args()
cells = json.loads(args.plan.read_text())
args.output.mkdir(exist_ok=True)
api = "https://arctic-shift.photon-reddit.com/api"
fields = {
    "posts": "id,subreddit,created_utc,title,selftext,author,url,is_self,link_flair_text",
    "comments": "id,subreddit,created_utc,body,author,parent_id,link_id",
}

def fetch(kind, ids, token):
    query = urllib.parse.urlencode({"ids": ",".join(ids), **({"fields": fields[kind]} if kind == "comments" else {})})
    url = f"{api}/{kind}/ids?{query}"
    started = time.monotonic()
    result = subprocess.run(["curl", "-sSL", "--max-time", "14", "--write-out", "\n%{http_code}", url],
                            capture_output=True, text=True)
    body, _, code = result.stdout.rpartition("\n")
    info = {"kind": kind, "requested": ids, "http": code, "seconds": round(time.monotonic() - started, 3)}
    info["sha256"] = hashlib.sha256(body.encode()).hexdigest()
    if result.returncode or code != "200":
        info["error"] = result.stderr.strip() or body[:250]
        info["rows"] = []
    else:
        info["rows"] = json.loads(body)["data"]
    (args.output / f"{token}.json").write_text(json.dumps(info, ensure_ascii=False))
    print(token, code, len(info["rows"]), info["seconds"], flush=True)

jobs = []
for kind in fields:
    ids = list(dict.fromkeys(i for cell in cells if cell["kind"] == kind and cell["complete"] for i in cell["ids"]))
    jobs.extend((kind, ids[lo:lo + args.batch], f"{kind}-{lo:05}") for lo in range(0, len(ids), args.batch))
with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
    list(pool.map(lambda job: fetch(*job), jobs))
