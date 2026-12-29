"""Find the exact Ulule backlog with no prior first-party API request."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlsplit

root=Path(__file__).parent
repo=root.parent
load = lambda file: json.loads(file.read_text())
def write(name,data):
    (root/name).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")

capture_paths = sorted(repo.glob("batch72/live*/captures.ndjson"))
capture_paths += sorted(repo.glob("batch7[3-6]/captures*.ndjson"))
capture_paths += sorted(repo.glob("batch7[3-6]/*/captures*.ndjson"))
attempted = set()
attempt_audit={}
for path in capture_paths:
    data=path.read_bytes()
    ids={json.loads(line)["native_id"] for line in data.splitlines() if line}
    attempted.update(ids)
    attempt_audit[str(path.relative_to(repo))]={"unique_ids":len(ids),"sha256":sha256(data).hexdigest()}
scope = load(root/"review-inputs.json")
quarantine = set(scope["past_named_quarantine_routes"])
base = repo/"batch89"
prior = set(load(base/"prior-cohort-credits.json")) | set(load(base/"credited-ids.json"))
exact = prior | set(load(repo/"batch73/population-credit-raw.json"))
assert len(exact)==52439
with gzip.open(repo/"batch73/population-rebuilt.ndjson.gz","rt") as source:
    known = {row["native_id"]:row for line in source if (row:=json.loads(line))}
seen = exact | attempted
unrequested=[row for i,row in known.items() if i not in seen and row["launch_utc"][:4]!="2010"
             and urlsplit(row["canonical_url"]).path.strip("/").casefold() not in quarantine]
unrequested.sort(key=lambda r:r["launch_utc"],reverse=True)
assert len(unrequested)==len({r["native_id"] for r in unrequested})==len({r["canonical_url"].rstrip("/") for r in unrequested})
write("open-native-ids.json",[r["native_id"] for r in unrequested])
write("inventory.json",[dict(r,queue_position=j,archive=r.get("source_url")) for j,r in enumerate(unrequested,1)])
write("prior-cohort-credits.json",sorted(prior))
write("input-audit.json",{"untested_exact_ids":len(unrequested),"prior_exact_id_guard_size":len(exact),
                         "historical_not_fully_attributed_launches_quarantined":8,"sources":attempt_audit})
(root/"manual.tsv").touch()
write("regional-evidence.json",[])
print(len(unrequested))
