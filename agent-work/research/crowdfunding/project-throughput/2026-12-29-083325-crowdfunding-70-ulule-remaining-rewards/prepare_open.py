"""Reconstruct the native queue not requested in the previous Ulule reward pass."""
import base64
import gzip
import json
from hashlib import sha256
from pathlib import Path

root = Path(__file__).parent
preceding = root.parent / "batch97"

def read(name):
    return json.loads((preceding / name).read_text())

def write(name, value):
    (root / name).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")

cursor = (preceding / "open-status.json.gz.b64").read_bytes()
open_cases = dict(json.loads(gzip.decompress(base64.b64decode(cursor))))
prior = set(read("prior-cohort-credits.json")) | set(read("credited-ids.json"))
inventory = [row for row in read("inventory.json") if row["native_id"] in open_cases]
ids = sorted(open_cases.keys() - set(read("reward-priority-ids.json")))
assert len(ids) == 1874 and len(inventory) == len(open_cases) == 4766
assert not prior & open_cases.keys()
write("inventory.json", inventory)
write("inherited-holds.json", open_cases)
write("open-native-ids.json", list(open_cases))
write("reward-priority-ids.json", ids)
write("prior-cohort-credits.json", sorted(prior))
write("input-audit.json", {
    "previous_open": len(open_cases), "new_attempt_queue": len(ids),
    "previous_open_cursor_sha256": sha256(cursor).hexdigest(),
})
