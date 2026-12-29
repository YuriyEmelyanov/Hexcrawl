"""Rebase the saved Ulule originals and retain historical launch exclusions."""

import argparse
import base64
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlsplit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("previous", type=Path)
parser.add_argument("historical", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
previous, history, target = args.previous, args.historical, args.output

def load(path):
    return json.loads(path.read_text())
def write(name,value):
    (target/name).write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")

prior=set(load(previous/"prior-cohort-credits.json"))|set(load(previous/"credited-ids.json"))
exact=set(load(history/"population-credit-raw.json"))|prior
frontier=dict(json.loads(gzip.decompress(base64.b64decode((previous/"open-status.json.gz.b64").read_bytes()))))
quarantine=set(load(history/"full-reconciliation-audit.json")["missing_exact_before_archive_routes"])
quarantine.update(load(previous/"review-inputs.json")["past_named_quarantine_routes"])
inventory=[]
quarantined={}
for row in load(previous/"inventory.json"):
    native=row["native_id"]
    if native not in frontier:
        continue
    canonical=urlsplit(row["canonical_url"]).path.strip("/").casefold()
    assert native not in exact
    if row["launch_utc"][:4]=="2010" or canonical in quarantine:
        quarantined[native]="historical_campaign_route_or_early_aggregate"
    else:
        inventory.append(row)
assert len(inventory)+len(quarantined)==len(frontier)
open_ids={r["native_id"] for r in inventory}
counts=Counter()
output=target/"captures-snapshot.ndjson"
expected=set(open_ids)
with (previous/"captures-snapshot.ndjson").open() as source, output.open("w") as stream:
    for line in source:
        r=json.loads(line)
        i=r["native_id"]
        if i not in open_ids:
            continue
        expected.remove(i)
        f=r["fields"]
        counts[(bool(f["description"]["paragraphs"]),bool(f["description_funding"]["paragraphs"]),
                bool(r["reward_titles"]),frontier[i])]+=1
        stream.write(line)
assert not expected
write("inventory.json",inventory)
write("prior-cohort-credits.json",sorted(prior))
write("open-native-ids.json",[r["native_id"] for r in inventory])
write("inherited-holds.json",frontier)
write("regional-evidence.json",[])
write("input-audit.json",{"prior_exact_credited_ulule":len(exact),"recorded_credited_ulule":len(exact)+8,"remaining":len(inventory),
    "by_previous_hold":dict(Counter(frontier.values())), "field_availability":[[*k,n] for k,n in sorted(counts.items())],
    "historical_priority_exclusions":quarantined,
    "historical_eight_credit_treatment": "Seven independently recorded legacy routes and one early unattributed aggregate are carried forward. The source selection carried historical route and early 2010 exclusions and this replay applies them again.",
    "sha256":{f.name:sha256(f.read_bytes()).hexdigest() for f in [previous/"credited-ids.json",previous/"open-status.json.gz.b64",previous/"captures-snapshot.ndjson",output]}})
(target/"manual.tsv").touch()
print(len(inventory),len(exact),len(quarantined))
