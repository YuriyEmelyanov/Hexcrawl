"""Verify final partition, outcome, and cross-batch native identity."""

import base64
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).parent
before = 542754
known = 781540
ulule_before = 52557
read = lambda file: json.loads(file.read_text())
audit = read(root / "merge-audit.json")
credit_files = [root.parent / "batch73/population-credit-raw.json", root / "prior-cohort-credits.json"]
previous = set().union(*(read(path) for path in credit_files))
credited = set(read(root / "credited-ids.json"))
hold = dict(json.loads(gzip.decompress(base64.b64decode((root / "open-status.json.gz.b64").read_bytes()))))
originals = {row["native_id"]: row for line in (root / "captures-snapshot.ndjson").open() if (row := json.loads(line))}
assert len(previous) == ulule_before - 8
assert len(originals) == audit["eligible_frontier"]
assert credited.isdisjoint(hold) and credited.union(hold) == set(read(root / "open-native-ids.json"))
assert credited.isdisjoint(previous)

manifest = []
decisions = {}
for path in sorted(root.glob("decisions-[0-9]*.ndjson")):
    literal = path.read_bytes()
    rows = [json.loads(row) for row in literal.splitlines()]
    manifest.append({"file":path.name, "rows":len(rows), "sha256":hashlib.sha256(literal).hexdigest()})
    for row in rows:
        ident = row["native_id"]
        assert ident not in decisions
        expected = originals[ident]
        assert row["source_sha256"] == expected["body_sha256"]
        assert row["source_url"] == expected["source_url"]
        assert row["verdict"] == ("included" if ident == 173283 else "excluded")
        assert row["scope_evidence"] and row["author_statement"]["excerpt"]
        decisions[ident] = row
assert set(decisions) == credited
assert 173283 in decisions and decisions[173283]["rule"]=="ready_regional_hexcrawl"
assert len({urlsplit(r["canonical_url"]).path.strip("/").casefold() for r in decisions.values()}) == len(credited)
assert dict(Counter(r["platform_outcome"] for r in decisions.values())) == audit["by_status"]
total = before + len(credited)
proof = {
    "total_before": before, "new_unique_ulule": len(credited), "total_after": total,
    "known_unique": known, "target": (known * 7 + 9) // 10, "remaining": (known * 7 + 9) // 10 - total,
    "platform_reviewed_before": ulule_before, "platform_reviewed_after": ulule_before + len(credited),
    "prior_exact_guard": len(previous), "overlap": 0, "files": manifest,
}
(root / "verification.json").write_text(json.dumps(proof, indent=2) + "\n")
print({key: value for key, value in proof.items() if key != "files"})
