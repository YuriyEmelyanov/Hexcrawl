"""Combine preserved unresolved campaign originals without making more API requests."""
import base64
import gzip
import json
from collections import Counter
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).parent
repo = root.parent
def load(path):
    return json.loads(path.read_text())
def rows(path):
    return map(json.loads, path.open())
def write(name,data):
    (root/name).write_text(json.dumps(data,separators=(",",":"),ensure_ascii=False)+"\n")

prior_a=repo/"batch73"
prior_b=repo/"batch74"
prior_c=repo/"batch75"
originally_reviewed=prior_a/"population-credit-raw.json"
a_reviews={r["native_id"] for r in rows(prior_a/"decisions.ndjson")}
assert len(a_reviews)==445
b_reviews=set(load(prior_b/"credited-ids.json"))
c_reviews=set(load(prior_c/"credited-ids.json"))
credit=set(load(originally_reviewed)) | a_reviews | b_reviews | c_reviews
older_audit=load(prior_a/"full-reconciliation-audit.json")
quarantine=set(older_audit["missing_exact_before_archive_routes"])
open_a=dict(load(prior_a/"fresh-hold-reasons.json"))
open_a={i:r for i,r in open_a.items() if r!="already_credited_or_alias"}
assert len(open_a)==1072

def retained(prior):
    return dict(json.loads(gzip.decompress(base64.b64decode((prior/"open-status.json.gz.b64").read_bytes()))))
open_b=retained(prior_b)
open_c=retained(prior_c)
a_queue={r["native_id"]:r for r in load(prior_a/"inventory.json")}
b_queue={r["native_id"]:r for r in load(prior_b/"inventory.json")}
c_queue={r["native_id"]:r for r in load(prior_c/"inventory.json")}
history={}
selected={}
rejected=Counter()
source_counts=Counter()
projection_hashes={}
for name,previous,witness,inputs,holds in [
        ("023142",prior_a,"captures.ndjson",a_queue,open_a),
        ("025243",prior_b,"captures-snapshot.ndjson",b_queue,open_b),
        ("033508",prior_c,"captures-snapshot.ndjson",c_queue,open_c)]:
    path=previous/witness
    projection_hashes[name]=sha256(path.read_bytes()).hexdigest()
    for c in rows(path):
        i=c["native_id"]
        if i not in holds or i not in inputs:
            continue
        if i in credit:
            rejected["exact_prior_credit"]+=1
            continue
        if c.get("http_status")!=200 or c.get("failure"):
            rejected["missing_original"]+=1
            continue
        r=inputs[i]
        route=urlsplit(r["canonical_url"]).path.strip("/").casefold()
        if route in quarantine or r["launch_utc"][:4]=="2010":
            rejected["prearchive_route_or_aggregate"]+=1
            continue
        if i in selected:
            raise SystemExit(f"Duplicate prior cohorts: {i}")
        row=r.copy()
        row["queue_position"]=len(selected)+1
        selected[i]=row
        history[i]=c
        source_counts[name]+=1
assert set(selected)==set(history)
assert set(selected).isdisjoint(credit)
write("inventory.json",list(selected.values()))
write("open-native-ids.json",list(selected))
write("prior-cohort-credits.json",sorted(a_reviews|b_reviews|c_reviews))
write("review-inputs.json",{"selected_originals":len(selected),"selection_by_original_cohort":source_counts,
 "quarantined":rejected,"prior_credit_by_cohort":{"past":len(credit),"023142":len(a_reviews),"025243":len(b_reviews),"033508":len(c_reviews)},
 "original_projection_sha256":projection_hashes,"past_named_quarantine_routes":sorted(quarantine)})
(root/"captures.ndjson").write_text("".join(json.dumps(c,ensure_ascii=False)+"\n" for c in history.values()))
