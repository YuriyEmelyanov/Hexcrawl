"""Verify the native credit delta and the saved evidence source shards."""
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).parent
before, known = 544003, 781540

def read(name):
    return json.loads((root / name).read_text())

proof = read("verification.json")
prior = set(read("prior-cohort-credits.json"))
previous = set(json.loads((root.parent / "batch98" / "credited-ids.json").read_text()))
new = set(read("credited-ids.json"))
assert previous <= prior
assert not new & prior
records = []
for manifest in (proof["files"], proof["source_receipts"]):
    for shard in manifest:
        raw = (root / shard["file"]).read_bytes()
        if shard["file"].endswith(".b64"):
            raw = gzip.decompress(base64.b64decode(raw))
        assert sha256(raw).hexdigest() == shard["sha256"]
        rows = [json.loads(line) for line in raw.splitlines()]
        assert len(rows) == shard["rows"]
        if manifest is proof["files"]:
            records.extend(rows)
assert len(records) == len(new) and {r["native_id"] for r in records} == new
assert all(r["platform"] == "Ulule" and r["original_reward_details"] for r in records)
audit = {
    "previous_reviewed": before,
    "known_launches": known,
    "new_reviewed": len(new),
    "next_reviewed": before + len(new),
    "previous_stage_overlap": len(new & previous),
    "prior_credit_overlap": len(new & prior),
    "strict_target_reached": 10 * (before + len(new)) >= 7 * known,
}
(root / "launch-union-audit.json").write_text(json.dumps(audit, indent=2) + "\n")
print(audit)
