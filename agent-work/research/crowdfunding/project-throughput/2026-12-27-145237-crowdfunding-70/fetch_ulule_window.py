"""Retrieve the public operator's full project details for unresolved known Ulule IDs."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import argparse
import json
from pathlib import Path
import subprocess
import time


def fetch(row):
    native = row["native_id"]
    url = f"https://api.ulule.com/v1/projects/{native}"
    try:
        p = subprocess.run(
            ["curl","--silent","--show-error","--max-time","9","--write-out","\n%{http_code}",url],
            capture_output=True, timeout=11, check=False,
        )
        payload, _, code = p.stdout.rpartition(b"\n")
        if p.returncode!=0 or code!=b"200":
            return {"native_id":native,"source_url":url,"status":"unavailable","http":code.decode("ascii","replace"),"curl_exit":p.returncode}
        data = json.loads(payload)
        if data.get("id") != native or data.get("date_start","")[:10] != row["launch_utc"][:10]:
            return {"native_id":native,"source_url":url,"status":"native_identity_or_date_conflict"}
        if data.get("absolute_url","").rstrip("/") != row["canonical_url"].rstrip("/") or data.get("finished") is not True:
            return {"native_id":native,"source_url":url,"status":"route_or_phase_conflict"}
        lang = data.get("lang") or "fr"
        return dict(
            row, source_url=url, status="retrieved",
            body_hash=sha256(payload).hexdigest(),
            source_fields=["description_"+lang,"description_funding_"+lang],
            campaign_description=data.get("description_"+lang),
            campaign_uses=data.get("description_funding_"+lang),
            language=lang,
        )
    except (subprocess.TimeoutExpired, ValueError, UnicodeError) as error:
        return {"native_id":native,"source_url":url,"status":"unavailable","error_type":type(error).__name__}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--seconds", type=float)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    prior = set()
    if args.resume and args.output.is_file():
        with args.output.open() as previous:
            prior.update(row["native_id"] for row in map(json.loads, previous))
    end = float("inf") if args.seconds is None else time.monotonic() + args.seconds
    with args.source.open() as file, args.output.open("a" if args.resume else "w") as stream:
        rows = [row for row in map(json.loads, file) if row["native_id"] not in prior]
        width = 3 * args.workers
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            for start in range(0, len(rows), width):
                if time.monotonic() >= end:
                    break
                for item, result in zip(rows[start:start + width], pool.map(fetch, rows[start:start + width])):
                    result["queue_position"] = item["queue_position"]
                    print(json.dumps(result, ensure_ascii=False), file=stream, flush=True)


if __name__ == "__main__":
    main()
