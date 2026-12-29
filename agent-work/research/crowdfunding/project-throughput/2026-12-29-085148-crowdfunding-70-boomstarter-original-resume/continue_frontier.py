"""Rebase the Boomstarter work queue on an already published stage."""
import argparse
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("prior",type=Path)
parser.add_argument("output",type=Path)
args=parser.parse_args()
previous=args.prior
dest=args.output

def read(path):
    return json.loads(path.read_text())
def write(name,data):
    (dest/name).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")

credits=set(read(previous/"credited-ids.json"))
holds=dict(json.loads(gzip.decompress(base64.b64decode((previous/"open-status.json.gz.b64").read_bytes()))))
attempted=set(read(previous/"fresh-attempted.json"))
assert not credits & holds.keys()
items=[]
for line in (previous/"joined.ndjson").read_text().splitlines():
    row=json.loads(line)
    native=row["native_id"]
    if native in holds:
        row["prior_stage_hold"]=holds[native]
        items.append(row)
assert len(items)==len(holds)
(dest/"joined.ndjson").write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in items))
new_queue=[]
for line in (previous/"primary-bulk-queue.ndjson").read_text().splitlines():
    row=json.loads(line)
    if row["native_id"] in holds and row["native_id"] not in attempted:
        new_queue.append(row)
(dest/"primary-bulk-queue.ndjson").write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in new_queue))
write("additional-exclusion-ids.json",sorted(credits))
write("cohort-audit.json",{"inherited_open":len(holds),"new_archive_queue":len(new_queue),
    "excluded_published_prior_stage_credits":len(credits),"already_attempted_and_left_open":len(holds.keys()&attempted),
    "already_attempted_ids_digest":sha256((previous/"fresh-attempted.json").read_bytes()).hexdigest(),
    "prior_stage_credit_sha256":sha256((previous/"credited-ids.json").read_bytes()).hexdigest(),
    "prior_open_status_sha256":sha256((previous/"open-status.json.gz.b64").read_bytes()).hexdigest()})
