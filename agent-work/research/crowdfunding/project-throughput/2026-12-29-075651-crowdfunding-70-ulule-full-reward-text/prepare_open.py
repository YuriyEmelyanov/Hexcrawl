"""Rebase the saved Ulule queue against the exact published native-ID union."""
import base64,gzip,json
from hashlib import sha256
from pathlib import Path
root=Path(__file__).parent
repo=root.parent
last=repo/"batch95"
def read(path):return json.loads(path.read_text())
def write(name,value):(root/name).write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")
cursor=last/"open-status.json.gz.b64"
open_cases=dict(json.loads(gzip.decompress(base64.b64decode(cursor.read_bytes()))))
credit=set(read(last/"prior-cohort-credits.json"))|set(read(last/"credited-ids.json"))
exact=credit|set(read(repo/"batch73/population-credit-raw.json"))
assert len(open_cases)==5133 and len(exact)==53215 and open_cases.keys().isdisjoint(exact)
rows=[r for r in read(last/"inventory.json") if r["native_id"] in open_cases]
assert len(rows)==len(open_cases)
captures=[line for line in (last/"captures-snapshot.ndjson").open() if json.loads(line)["native_id"] in open_cases]
assert len(captures)==len(rows)
(root/"captures-snapshot.ndjson").write_text("".join(captures))
write("inventory.json",rows)
write("open-native-ids.json",list(open_cases))
write("inherited-holds.json",open_cases)
write("prior-cohort-credits.json",sorted(credit))
write("regional-evidence.json",[])
write("input-audit.json",{"selected":len(rows),"previous_exact_native_ids":len(exact),"prior_open_sha256":sha256(cursor.read_bytes()).hexdigest()})
(root/"manual.tsv").touch()
