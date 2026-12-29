"""Read-only invariants for the saved distinct Ulule batch and its continuation."""
from pathlib import Path
import base64
import gzip
import json

root = Path(__file__).parent
audit = json.loads((root / "merge-audit.json").read_text())
reviewed = [
    json.loads(line) for path in sorted(root.glob("decisions-[0-9]*.ndjson"))
    for line in path.read_text().splitlines()
]
decisions = {r["native_id"]: r for r in reviewed}
retained = dict(json.loads(gzip.decompress(base64.b64decode((root / "open-status.json.gz.b64").read_bytes()))))
attempted = set(json.loads((root / "fresh-attempted.json").read_text()))
outstanding = set(json.loads((root / "open-native-ids.json").read_text()))
receipts = [
    json.loads(line) for path in root.glob("receipt-*.ndjson.gz.b64")
    for line in gzip.decompress(base64.b64decode(path.read_bytes())).splitlines()
]
assert len(decisions) == len(reviewed) == audit["reviewed"]
assert set(decisions) == set(json.loads((root / "credited-ids.json").read_text()))
assert set(decisions).isdisjoint(retained)
assert set(attempted).isdisjoint(outstanding)
assert set(retained) - attempted == outstanding
assert len(retained) + len(reviewed) == audit["eligible_frontier"]
assert len(attempted) == len(receipts) == audit["originals_attempted"]
assert set(attempted) == {r["native_id"] for r in receipts}
for r in reviewed:
    assert r["platform"] == "Ulule" and r["verdict"] == "excluded"
    assert "2010-01-01" <= r["launch_utc"][:10] < "2026-12-04"
    assert r["source_url"] and r["canonical_url"] and r["scope_evidence"]
for item in json.loads((root / "regional-evidence.json").read_text()):
    assert item["native_id"] in set(decisions) | set(retained)
    assert item["rating_input"] is None
print(f"{len(reviewed)} distinct decisions; {len(attempted)} original attempt receipts; {len(outstanding)} original requests remain.")
