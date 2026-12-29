"""Verify stage decisions and preserve small, addressable archive receipts."""
import base64
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from native_archive import route

root=Path(__file__).parent
def read(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
def write(path,value):
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")

prior=root.parent/"batch77"
old=set(json.loads((prior/"credit-ids.json").read_text()))|set(json.loads((prior/"credited-ids.json").read_text()))
plus=root/"additional-exclusion-ids.json"
if plus.is_file():
    old.update(json.loads(plus.read_text()))
inventory={row["native_id"]:row for row in read(root/"joined.ndjson")}
assert not old & inventory.keys()
artifacts=sorted(root.glob("decisions-*.ndjson"))
decisions=[row for artifact in artifacts for row in read(artifact)]
assert len(decisions)==len({row["native_id"] for row in decisions})
assert len(decisions)==json.loads((root/"merge-audit.json").read_text())["reviewed"]
assert all(row["platform"]=="Boomstarter" and row["verdict"]=="excluded" and
           row["scope_evidence"] and row["launch_proof"] and
           re.fullmatch(r"[a-f0-9]{64}",row["source_sha256"]) and
           route(row["canonical_url"])==route(inventory[row["native_id"]]["canonical_url"])
           for row in decisions)
assert not old & {row["native_id"] for row in decisions}
receipt_manifest={}
for path in root.glob("receipt-*.ndjson.gz.b64"):
    path.unlink()
for name in ("primary-captures.ndjson", "primary-bulk-snapshot.ndjson", "retained-first-pass.ndjson"):
    path=root/name
    if not path.exists():
        continue
    stage_name={"primary-captures.ndjson":"probe", "primary-bulk-snapshot.ndjson":"original", "retained-first-pass.ndjson":"retained"}[name]
    results=read(path)
    refs=[]
    for offset in range(0,len(results),300):
        projected=[]
        for row_number,row in enumerate(results[offset:offset+300],offset+1):
            evidence={key:row[key] for key in ("expected_native_id","expected_canonical_url","native_id",
                  "canonical_url","archive_url","status","source_sha256","source_bytes_examined","story_chars",
                  "positive_launch_witness","outcome_evidence","observed_error","prior_capture_batch","prior_capture_file","http_status","retry_after") if key in row}
            evidence["capture_row"]=row_number
            projected.append(evidence)
        body="".join(json.dumps(item,ensure_ascii=False,separators=(",",":"))+"\n" for item in projected).encode()
        receipt=root/f"receipt-{stage_name}-{offset:04d}.ndjson.gz.b64"
        receipt.write_bytes(base64.b64encode(gzip.compress(body,mtime=0))+b"\n")
        refs.append(dict(file=receipt.name,records=len(projected),sha256=sha256(body).hexdigest(),
                         from_row=offset+1,through_row=offset+len(projected)))
    receipt_manifest[name]=refs
    assert len({row["expected_native_id"] for row in results})==len(results)
    for row in decisions:
        if row["archive_file"]==name:
            source=results[row["archive_row"]-1]
            assert source["native_id"]==row["native_id"] and source["source_sha256"]==row["source_sha256"]
            assert source["status"]=="ready_to_review"
            assert source["archive_url"]==row["archive_url"]
write(root/"receipt-manifest.json",receipt_manifest)
write(root/"verification.json",{"prior_exact_native_credit_guard":len(old),
    "original_decision_archive_rows":dict(Counter(row["archive_file"] for row in decisions)),
    "decision_shards":[{"file":path.name,"sha256":sha256(path.read_bytes()).hexdigest()} for path in artifacts],
    "decision_count":len(decisions),"duplicate_decision_ids":0,"overlap_with_prior_native_credit":0})
