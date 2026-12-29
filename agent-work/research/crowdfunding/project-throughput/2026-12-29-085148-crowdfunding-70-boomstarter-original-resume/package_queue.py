"""Preserve unattempted campaign routes and exact resume cursor."""
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path

root=Path(__file__).parent
pending=set(json.loads((root/"next-native-ids.json").read_text()))
fresh = set()
archive_inputs = root / "archival-originals.ndjson"
if archive_inputs.exists():
    fresh = {row["expected_native_id"] for row in map(json.loads, archive_inputs.open())}

prior=set()
if (root/"prior-fresh-attempted.json").exists():
    prior=set(json.loads((root/"prior-fresh-attempted.json").read_text()))
artifacts=[]
for path in root.glob("archive-queue-*.ndjson.gz.b64"):
    path.unlink()
allowed_fields=("native_id","title","canonical_url","original_url","capture","route","population_source",
                "population_outcome","population_launch_proof")
queue=[{key:row[key] for key in allowed_fields} for row in map(json.loads,(root/"primary-bulk-queue.ndjson").open())
       if row["native_id"] in pending-fresh-prior]
assert len(queue)==len({row["native_id"] for row in queue})
for offset in range(0,len(queue),460):
    body="".join(json.dumps(row,ensure_ascii=False,separators=(",",":"))+"\n" for row in queue[offset:offset+460]).encode()
    file=root/f"archive-queue-{offset:04d}.ndjson.gz.b64"
    file.write_bytes(base64.b64encode(gzip.compress(body,mtime=0))+b"\n")
    artifacts.append({"path":file.name,"sha256":sha256(body).hexdigest(),
                      "rows":len(queue[offset:offset+460])})
audit_path=root/"merge-audit.json"
audit=json.loads(audit_path.read_text())
audit["eligible_unattempted_archive_queue"]=len(queue)
audit_path.write_text(json.dumps(audit,ensure_ascii=False,separators=(",",":"))+"\n")
(root/"archive-queue-manifest.json").write_text(json.dumps({"eligible_unattempted":len(queue),
 "files":artifacts,"prior_credit_guard_ref":"credited-ids.json","all_current_open_ref":"next-native-ids.json"},
 ensure_ascii=False,separators=(",",":"))+"\n")
