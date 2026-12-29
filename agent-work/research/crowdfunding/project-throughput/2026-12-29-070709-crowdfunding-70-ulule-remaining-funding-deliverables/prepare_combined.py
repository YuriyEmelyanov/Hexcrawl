"""Combine the remaining complete Ulule originals without overlapping past credit."""
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlsplit

root=Path(__file__).parent
repo=root.parent
def load(file):
    return json.loads(file.read_text())
def write(name,data):
    (root/name).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")

prior = set(load(repo/"batch90/prior-cohort-credits.json")) | set(load(repo/"batch90/credited-ids.json"))
exact = prior | set(load(repo/"batch73/population-credit-raw.json"))
assert len(exact)==52549
inventory=[]
captures={}
holds={}
sources={}
for batch, count in (("batch87",1032),("batch89",4174),("batch90",593)):
    src=repo/batch
    open_file=src/"open-status.json.gz.b64"
    subset=dict(json.loads(gzip.decompress(base64.b64decode(open_file.read_bytes()))))
    assert len(subset)==count and subset.keys().isdisjoint(exact|holds.keys())
    orig = {r["native_id"]:r for line in (src/"captures-snapshot.ndjson").open() if (r:=json.loads(line))}
    own_inventory = [dict(r, source_stage=batch) for r in load(src/"inventory.json") if r["native_id"] in subset]
    assert len(own_inventory)==len(subset) and subset.keys()<=orig.keys()
    inventory.extend(own_inventory)
    holds.update(subset)
    captures.update({i:orig[i] for i in subset})
    sources[batch]={"rows":count,"open_queue_sha256":sha256(open_file.read_bytes()).hexdigest()}
assert len(inventory)==len(holds)==len(captures)==5799
assert len({urlsplit(r["canonical_url"]).path.strip("/").casefold() for r in inventory})==len(inventory)
for i,r in enumerate(inventory,1):
    r["queue_position"]=i
write("inventory.json",inventory)
write("open-native-ids.json",list(holds))
write("prior-cohort-credits.json",sorted(prior))
write("inherited-holds.json",holds)
write("regional-evidence.json",[])
write("input-audit.json",{"remaining_cohorts":sources,"selected":len(holds),"prior_exact_id_guard":len(exact)})
(root/"captures-snapshot.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in captures.values()))
(root/"manual.tsv").touch()
