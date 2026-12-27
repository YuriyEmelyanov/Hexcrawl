"""Preserve the frozen original-source Kickstarter queue and its retrieval sample."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
queue=json.loads((folder/"warc-queue.json").read_text())
parts=[]
for start in range(0,len(queue),400):
    name=f"warc-queue-{start:04d}.json.gz"
    part=queue[start:start+400]
    content=gzip.compress(json.dumps(part,ensure_ascii=False,separators=(",",":")).encode(),mtime=0)
    (folder/name).write_bytes(content)
    parts.append({"file":name,"start_zero_based":start,"row_count":len(part),
                  "sha256":sha256(content).hexdigest()})
(folder/"warc-queue-manifest.json").write_text(json.dumps({
    "candidate_count":len(queue),"identity":"original known inventory native ID and same UTC launch year and route",
    "record_fields":["launch_year","index_plan_path","index_plan_position","native_id","route","capture_locator"],
    "chunks":parts,
},indent=2)+"\n")
sample=[]
with (folder/"warc-pilot.ndjson").open() as stream:
    for row in map(json.loads,stream):
        expected=queue[row["index"]]
        assert row["native_id"]==expected[3]
        sample.append({k:row[k] for k in ("native_id","index","source_url","source_locator","reason","canonical_url") if k in row})
(folder/"warc-pilot-summary.json").write_text(json.dumps({
    "note":"Sample prior to adjudication; no launch is counted from retrieval.",
    "sample_size":len(sample),"valid_identity":sum("canonical_url" in row for row in sample),
    "failure_reasons":Counter(row["reason"] for row in sample if "reason" in row),
    "sample":sample,
},ensure_ascii=False,indent=2)+"\n")
