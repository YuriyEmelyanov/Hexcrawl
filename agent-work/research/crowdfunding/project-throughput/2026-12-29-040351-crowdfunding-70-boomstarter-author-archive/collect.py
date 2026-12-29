"""Read known public Wayback snapshots at a bounded shared rate."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import threading
import time
from native_archive import fetch

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("queue",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--limit",type=int)
    args=parser.parse_args()
    preceding=set()
    if args.output.exists():
        preceding={r["expected_native_id"] for r in map(json.loads,args.output.open())}
    items=[r for r in map(json.loads,args.queue.open()) if r["native_id"] not in preceding]
    items=items[:args.limit]
    lock=threading.Lock()
    pause=threading.Event()
    timestamp=0
    def read(record):
        nonlocal timestamp
        if pause.is_set():
            return None
        with lock:
            time.sleep(max(0,timestamp+0.25-time.monotonic()))
            timestamp=time.monotonic()
        if pause.is_set():
            return None
        result=fetch(record)
        result["expected_native_id"]=record["native_id"]
        result["expected_canonical_url"]=record["canonical_url"]
        if "429" in result.get("observed_error",""):
            pause.set()
        return result
    written=0
    with args.output.open("a") as out, ThreadPoolExecutor(max_workers=12) as pool:
        for index in range(0,len(items),64):
            for job in as_completed([pool.submit(read,r) for r in items[index:index+64]]):
                row=job.result()
                if row is not None:
                    print(json.dumps(row,ensure_ascii=False),file=out)
                    written+=1
                if written%20==0 or pause.is_set():
                    out.flush()
            if pause.is_set():
                print("HTTP 429 received. Pausing further requests.",flush=True)
                break
            if (index//64+1)%4==0:
                print(written,"exact original archival attempts",flush=True)
    print(written,flush=True)
if __name__=="__main__":
    main()
