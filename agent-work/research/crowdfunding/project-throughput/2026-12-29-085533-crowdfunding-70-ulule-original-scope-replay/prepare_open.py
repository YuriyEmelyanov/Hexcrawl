"""Combine previously fetched original Ulule reward bodies for open native IDs."""
import base64
import gzip
from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).parent
before = root.parent / "batch98"

def read(name):
    return json.loads((before / name).read_text())

def save(name, value):
    (root / name).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")

cursor = (before / "open-status.json.gz.b64").read_bytes()
open_rows = dict(json.loads(gzip.decompress(base64.b64decode(cursor))))
prior = set(read("prior-cohort-credits.json")) | set(read("credited-ids.json"))
inventory = [r for r in read("inventory.json") if r["native_id"] in open_rows]
assert len(inventory) == len(open_rows) == 4656
assert not prior & open_rows.keys()
cases = {}
source_notes = {}
for stage in ("batch97", "batch98"):
    source = root.parent / stage / "reward-captures.ndjson"
    raw = source.read_bytes()
    source_notes[stage] = {"sha256": sha256(raw).hexdigest(), "eligible": 0}
    for line in raw.split(b"\n")[:-1]:
        r = json.loads(line)
        i = r["native_id"]
        if open_rows.get(i) != "original_reward_scope_unresolved" or not r.get("reward_details"):
            continue
        assert i not in cases
        cases[i] = r
        source_notes[stage]["eligible"] += 1
assert set(cases) <= open_rows.keys()
save("inventory.json", inventory)
save("inherited-holds.json", open_rows)
save("open-native-ids.json", list(open_rows))
save("reward-priority-ids.json", sorted(cases))
save("prior-cohort-credits.json", sorted(prior))
save("input-audit.json", {
    "previous_open": len(open_rows), "retained_source_count": len(cases),
    "previous_open_cursor_sha256": sha256(cursor).hexdigest(), "sources": source_notes,
})
(root / "reward-captures.ndjson").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in cases.values()))
print(len(cases), "exact native originals with retained scope evidence")
