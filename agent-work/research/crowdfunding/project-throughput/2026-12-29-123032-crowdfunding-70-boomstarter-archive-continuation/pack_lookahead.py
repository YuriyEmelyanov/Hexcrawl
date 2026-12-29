"""Pack deduplicated unrequested archive positions for the next scoped pass."""
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).parent
manifest = {}
selected = set()
for group in ("original", "success"):
    for row in map(json.loads, (root / f"{group}-index" / "positions.ndjson").open()):
        selected.add(tuple(row[k] for k in ("expected_native_id", "capture_timestamp", "filename", "offset")))
for group in ("known", "membership_unresolved"):
    source = root / f"unused-{group}.ndjson"
    rows = list(map(json.loads, source.open()))
    native = {r["expected_native_id"] for r in rows}
    keys = {tuple(r[k] for k in ("expected_native_id", "capture_timestamp", "filename", "offset")) for r in rows}
    assert not selected & keys
    assert len(rows) == len(native) == len(keys)
    name = f"unused-{group}.ndjson.gz.b64"
    data = source.read_bytes()
    compressed = gzip.compress(data, mtime=0)
    (root/name).write_bytes(base64.b64encode(compressed)+b"\n")
    manifest[group] = {"rows":len(native),"cursor_ref":name,"ndjson_sha256":sha256(data).hexdigest(),
                       "compressed_sha256":sha256(compressed).hexdigest()}
    selected |= keys
(root/"next-archive-positions.json").write_text(json.dumps(manifest,indent=2)+"\n")
print({k:v["rows"] for k,v in manifest.items()})
