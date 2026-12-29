"""Reconcile the archived Kickstarter exclusion guard with additional saved ledgers."""
import argparse
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("batch", type=Path)
parser.add_argument("archive", type=Path)
parser.add_argument("--reported-kickstarter", type=int, required=True)
args = parser.parse_args()
root = args.batch
freeze = json.loads((root / "credit-source-inventory.json").read_text())
initial_guard = args.archive / "credit-exclusion-with-current.json"
assert sha256(initial_guard.read_bytes()).hexdigest() == "c9ebed9c78843282aed45c65640700dd18272667f5ba6228535c487d8955e591"
prior = set(json.loads(initial_guard.read_text()))
whole_guard = set(prior)
matrix = []
id_to_new_proof = {}
def rows(content, ndjson):
    return [json.loads(l) for l in content.splitlines() if l.strip()] if ndjson else json.loads(content)
def prior_id(row, file):
    native = row.get("native_id")
    if row.get("platform") not in (None, "Kickstarter") or not native or not str(native).isdigit():
        return None
    status = str(row.get("verdict",row.get("decision",row.get("disposition",row.get("status","")))))
    if file.startswith(("verdicts.", "candidate.")) and not status.startswith("W:"):
        return None
    if re.search(r"pending|unresolved|identity_hold|^U:|^H:|defer|candidate_only",status,re.I):
        return None
    if row.get("platform") is None and not file.startswith(("ks-", "kickstarter-")):
        return None
    return int(native)
for item in sorted(freeze["downloaded"],key=lambda x:x["path"]):
    folder, file = item["path"].split("/")[-2:]
    local = root / "credit-source" / (folder + "__"+file)
    raw = local.read_bytes()
    body = gzip.decompress(raw).decode() if file.endswith(".gz") else raw.decode()
    data = rows(body, ".ndjson" in file)
    if isinstance(data,dict):
        data = [data]
    assert isinstance(data,list),local
    ids = set()
    for pos,row in enumerate(data,1):
        if not isinstance(row,dict):
            raise TypeError((str(local),pos))
        native = prior_id(row,file)
        if native is None:
            continue
        ids.add(native)
        if native not in whole_guard:
            id_to_new_proof[native]=(item["path"],pos)
            whole_guard.add(native)
    matrix.append({"path":item["path"],"blob_sha":item["sha"],"content_sha256":sha256(raw).hexdigest(),
                     "rows":len(data),"guard_native_ids":len(ids),"already_in_initial_guard":len(ids&prior)})
population = set(json.loads((args.archive/"observed-base-set.json").read_text()))
with sqlite3.connect(args.archive/"webrobots.sqlite") as db:
    webrobots = {row[0] for row in db.execute("select distinct native_id from listing")}
queue = [json.loads(line) for line in (root/"queue.ndjson").read_text().splitlines()]
hits = [dict(native_id=row["native_id"],additional_prior_proof=id_to_new_proof[row["native_id"]]) for row in queue
        if row["native_id"] in id_to_new_proof]
delta = sorted(whole_guard-prior)
stats = {"reported_kickstarter_credits":args.reported_kickstarter,"initial_conservative_guard":len(prior),
         "supplemental_source_files":len(matrix),"supplemental_source_errors":freeze["failed"],
         "new_conservative_exclusion_ids":len(delta),"reconstructed_conservative_guard":len(whole_guard),
         "distance_from_reported_count":args.reported_kickstarter-len(whole_guard),
         "distance_interpretation":"difference in cardinality, not a proof of which projects are credited",
         "named_webrobots_before":len((webrobots&population)-prior),
         "named_webrobots_after":len((webrobots&population)-whole_guard),
         "exact_queue_input":len(queue),"exact_queue_overlap_supplement":len(hits),"exact_queue_overlap_proof":hits,
         "source_inventory":matrix}
(root/"supplemental-exclusion-ids.json").write_text(json.dumps(delta,separators=(",",":"))+"\n")
(root/"guard-audit.json").write_text(json.dumps(stats,ensure_ascii=False,separators=(",",":"))+"\n")
print({k:v for k,v in stats.items() if k not in ("source_inventory","exact_queue_overlap_proof")})
