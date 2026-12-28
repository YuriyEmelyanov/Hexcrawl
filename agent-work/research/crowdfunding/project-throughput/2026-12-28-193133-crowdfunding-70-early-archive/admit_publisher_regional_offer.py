"""Reconcile a publisher-confirmed regional release with its original native launch."""
from hashlib import file_digest
from pathlib import Path
import gzip
import json
import sys

local, source=map(Path,sys.argv[1:])
case=json.loads((local/"dotdungeon-publisher-evidence.json").read_text())
campaign=case["campaign"]
native=str(campaign["native_id"])
with gzip.open(local/"prior-replay-cache.json.gz","rt") as s:
    data=json.load(s)
with gzip.open(local/"legacy-credited-native.json.gz","rt") as s:
    historical={str(n) for n in json.load(s)}
credited=historical|{str(n) for p,n in data["native_keys"] if p=="Kickstarter"}
year=campaign["launch_utc"][:4]
assert native in set(data["named_population"][year])
assert native not in credited
matches=[]
for position,line in enumerate(source.open(),1):
    if campaign["canonical_url"] not in line:
        continue
    r=json.loads(line)
    if r.get("canonical_url")!=campaign["canonical_url"]:
        continue
    assert all(r.get(k)==campaign[k] for k in ("native_id","title","launch_utc","platform"))
    matches.append((r,position))
assert len(matches)==1
row,position=matches[0]
fields=("platform","native_id","title","canonical_url","launch_utc","state","original_frame","original_frame_row",
        "source_capture","source_line","source_row_in_line")
result={**{k:row.get(k) for k in fields},"stock_frame_row":position,"verdict":"included",
        "rule":"publisher_released_regional_hexcrawl_in_confirmed_campaign_edition",
        "scope_evidence_ref":"dotdungeon-publisher-evidence.json",
        "scope_evidence":case["evidence"]["ready_play"],"campaign_sponsorships":campaign["gross_sponsorships"]}
(local/"stocked-publisher-scope-decisions.ndjson").write_text(json.dumps(result,ensure_ascii=False)+"\n")
with source.open("rb") as s:
    fingerprint=file_digest(s,"sha256").hexdigest()
(local/"stocked-publisher-scope-audit.json").write_text(json.dumps({
    "matches":1,"stocked_input":str(source),"input_sha256":fingerprint,"input_row":position,
    "released_product":case["edition"],"case_file":"dotdungeon-publisher-evidence.json"
},indent=2)+"\n")
