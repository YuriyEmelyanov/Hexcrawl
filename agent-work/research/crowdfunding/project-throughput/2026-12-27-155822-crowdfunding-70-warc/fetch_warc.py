"""Recover original Kickstarter campaigns from the frozen indexed byte ranges."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
from pathlib import Path
import argparse
import json
import time

extract=import_module("2120_kickstarter_warc_restore").extract

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("queue",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--workers",type=int,default=12)
    parser.add_argument("--seconds",type=int,default=900)
    parser.add_argument("--existing",type=Path)
    args=parser.parse_args()
    prior={row['index']:row for row in map(json.loads,args.existing.open())} if args.existing else {}
    queue=json.loads(args.queue.read_text())
    assert all(row['native_id']==queue[i][3] for i,row in prior.items())
    started=time.monotonic()
    width=3*args.workers
    counts=Counter()
    def obtain(task):
        index,row=task
        return prior[index] if index in prior else extract(task)
    with ThreadPoolExecutor(max_workers=args.workers) as pool, args.output.open('w') as stream:
        for i in range(0,len(queue),width):
            if time.monotonic()-started>=args.seconds:
                break
            for row in pool.map(obtain,enumerate(queue[i:i+width],i)):
                print(json.dumps(row,ensure_ascii=False),file=stream,flush=True)
                counts[row.get("reason") or "original_identity_verified"]+=1
    print(json.dumps(counts,indent=2),flush=True)

if __name__=="__main__":
    main()
