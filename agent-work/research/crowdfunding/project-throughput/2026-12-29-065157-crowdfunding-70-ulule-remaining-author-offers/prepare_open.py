"""Rebase the larger retained cohort on both published Ulule ledgers."""
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).parent
repo = root.parent
prev = repo / "batch86"
older = repo / "batch87"
load = lambda file: json.loads(file.read_text())
def write(name, data):
    (root/name).write_text(json.dumps(data, ensure_ascii=False, separators=(",",":"))+"\n")

open_file = prev/"open-status.json.gz.b64"
open_cases = dict(json.loads(gzip.decompress(base64.b64decode(open_file.read_bytes()))))
prefixes = [prev/"prior-cohort-credits.json", prev/"credited-ids.json", older/"credited-ids.json"]
prior = set().union(*(load(f) for f in prefixes))
prior_full = prior | set(load(repo/"batch73/population-credit-raw.json"))
assert len(prior_full) == 52204
assert len(open_cases) == 4409 and open_cases.keys().isdisjoint(prior_full)
other_cohort = set(load(older/"open-native-ids.json"))
assert open_cases.keys().isdisjoint(other_cohort)
keep = {i: reason for i,reason in open_cases.items() if isinstance(reason,str)}
inventory = [r for r in load(prev/"inventory.json") if r["native_id"] in keep]
assert len(inventory) == len(keep)
saved = [line for line in (prev/"captures-snapshot.ndjson").open() if json.loads(line)["native_id"] in keep]
assert len(saved) == len(keep)
(root/"captures-snapshot.ndjson").write_text("".join(saved))
write("prior-cohort-credits.json", sorted(prior))
write("inherited-holds.json", keep)
write("inventory.json", inventory)
write("open-native-ids.json", list(keep))
write("regional-evidence.json", [])
write("input-audit.json", {"retained_open_cohort":len(keep),"disjoint_older_cohort":len(other_cohort),
    "guard_size":len(prior_full),"open_cohort_sha256":sha256(open_file.read_bytes()).hexdigest(),
    "credit_receipt_sha256":{f.parent.name+"/"+f.name:sha256(f.read_bytes()).hexdigest() for f in prefixes}})
(root/"manual.tsv").touch()
