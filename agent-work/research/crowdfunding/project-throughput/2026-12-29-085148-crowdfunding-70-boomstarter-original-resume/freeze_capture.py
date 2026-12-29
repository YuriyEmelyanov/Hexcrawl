"""Write a complete NDJSON snapshot while a collector may still be running."""
import json
from pathlib import Path

root=Path(__file__).parent
live=root/"primary-bulk-captures.ndjson"
lines=live.read_bytes().split(b"\n")
complete=lines[:-1]
seen=set()
for line in complete:
    item=json.loads(line)
    identity=item["expected_native_id"]
    assert identity not in seen
    seen.add(identity)
snapshot=root/"primary-bulk-snapshot.ndjson"
scratch=snapshot.with_suffix(".temporary")
scratch.write_bytes(b"\n".join(complete)+b"\n" if complete else b"")
scratch.replace(snapshot)
print(len(complete))
