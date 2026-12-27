"""Reconcile a bounded retry and an extended contiguous tail to the original queue positions."""
from collections import Counter
import json
from pathlib import Path
import sys

queue_file, first_file, retry_file, output, audit_file = map(Path, sys.argv[1:])
queue = list(map(json.loads, queue_file.open()))
first = list(map(json.loads, first_file.open()))
repeat = list(map(json.loads, retry_file.open()))
rows = {r["batch_position"]: r for r in first}
assert len(rows) == len(first)
audit = {"previous_failures": [], "extended_positions": 0, "positive_recoveries": 0}
for row in repeat:
    position = row["batch_position"]
    assert row["native_id"] == queue[position]["native_id"]
    if position in rows:
        previous = rows[position]
        assert previous["native_id"] == row["native_id"] and previous["status"] != "retrieved"
        audit["previous_failures"].append({
            "native_id": row["native_id"],
            "queue_position": position,
            "initial_http": previous.get("http"),
            "initial_curl_exit": previous.get("curl_exit"),
            "retry_http": row.get("http", "200" if row["status"] == "retrieved" else None),
            "retry_status": row["status"],
        })
        audit["positive_recoveries"] += int(row["status"] == "retrieved")
    else:
        audit["extended_positions"] += 1
    rows[position] = row
locations = sorted(rows)
assert locations == list(range(locations[0], locations[-1] + 1))
audit["initial_unique_attempts"] = len(first)
audit["final_unique_attempts"] = len(rows)
audit["final_status_counts"] = Counter(r["status"] for r in rows.values())
audit["next_position"] = locations[-1] + 1
output.write_text("".join(json.dumps(rows[k], ensure_ascii=False) + "\n" for k in locations))
audit_file.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
