"""Reconcile an hourly run against the pinned checkpoint before it."""
import json
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit


def route(url):
    value = urlsplit(url)
    return (value.hostname or "").removeprefix("www."), value.path.lower().strip("/")


root = Path(sys.argv[1])
end_ref, base_ref = sys.argv[2:4]
end = json.loads((root / end_ref).read_text())
ref = end_ref
known_ids, routes, reports = set(), set(), set()
totals = Counter()

while ref != base_ref:
    if ref in reports:
        raise ValueError(f"Checkpoint cycle at {ref}")
    reports.add(ref)
    checkpoint = json.loads((root / ref).read_text())
    increment = Counter()
    for ledger in checkpoint["decision_refs"]:
        for line in (root / ledger).read_text().split("\n"):
            if not line:
                continue
            row = json.loads(line)
            key = row["platform"], row["native_id"]
            canonical = row["platform"], route(row["canonical_url"])
            if key in known_ids or canonical in routes:
                raise ValueError(f"Duplicate in hourly run: {key}")
            known_ids.add(key)
            routes.add(canonical)
            increment[row["platform"]] += 1
    assert sum(increment.values()) == checkpoint["project_throughput"]["new_reviewed_unique"]
    assert increment == Counter(checkpoint["new_decisions_by_platform"])
    totals.update(increment)
    ref = checkpoint["previous_checkpoint_ref"]

before = json.loads((root / base_ref).read_text())
end_data, start_data = end["project_throughput"], before["project_throughput"]
assert end_data["reviewed_unique"] - start_data["reviewed_unique"] == sum(totals.values())
assert end_data["reviewed_unique"] == sum(x["reviewed"] for x in end["platform_coverage"])
assert end_data["known_unique"] == sum(x["minimum_known"] for x in end["platform_coverage"])
threshold = (13 * end_data["known_unique"] + 19) // 20
assert end_data["target_remaining"] == max(0, threshold - end_data["reviewed_unique"])
print(json.dumps({
    "completed_checkpoints": len(reports),
    "new_reviewed_per_platform": dict(totals),
    "known_delta": end_data["known_unique"] - start_data["known_unique"],
    "reviewed_unique": end_data["reviewed_unique"],
    "known_unique": end_data["known_unique"],
    "required": threshold,
    "remaining": end_data["target_remaining"],
}, ensure_ascii=False))
