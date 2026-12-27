"""Re-read archive records previously rejected by the captured protocol version."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys
from warc_restore import extract

source, queue_file, output, audit = map(Path, sys.argv[1:5])
baseline=[json.loads(line) for line in source.open() if line.endswith("\n")]
queue=json.loads(queue_file.read_text())
redo=[(row["index"],queue[row["index"]]) for row in baseline
      if row.get("reason")=="not_original_http_200_response"]
prior={}
if output.exists():
    prior={row["index"]:row for row in map(json.loads,output.open())}
jobs=[task for task in redo if task[0] not in prior]
with output.open("a") as stream, ThreadPoolExecutor(max_workers=12) as pool:
    for row in pool.map(extract,jobs):
        assert row["index"] not in prior and baseline[row["index"]]["native_id"]==row["native_id"]
        print(json.dumps(row,ensure_ascii=False),file=stream,flush=True)
        prior[row["index"]]=row
audit.write_text(json.dumps({
    "candidate_count":len(redo),"retested":len(prior),
    "results":Counter(row.get("reason") or "original_identity_verified" for row in prior.values()),
},indent=2)+"\n")
