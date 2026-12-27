"""Preserve an immutable interval of the original Ulule request queue."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys


def main():
    directory = Path(sys.argv[1])
    start, queue_length = map(int, sys.argv[2:4])
    prior = json.loads(Path(sys.argv[4]).read_text())
    source = directory / "full-source.ndjson"
    statuses = ("native_id", "queue_position", "status", "source_url", "http",
                "curl_exit", "error_type", "body_hash", "source_fields", "language")
    reviewed = {row["native_id"] for p in directory.glob("ulule-*-decisions.ndjson")
                for row in map(json.loads, p.open())}
    protected = {row["native_id"]: row for p in directory.glob("ulule-*-holds.ndjson")
                 for row in map(json.loads, p.open())}
    chunks = []
    counts = Counter()
    seen = set()
    marks = []
    for position, row in enumerate(map(json.loads, source.open()), start):
        native = row["native_id"]
        assert native not in seen and row["queue_position"] == position
        seen.add(native)
        item = {key: row[key] for key in statuses if key in row}
        if native in reviewed:
            disposition = "reviewed_new"
        elif row["status"] != "retrieved":
            disposition = row["status"]
        elif native in protected:
            disposition = "hold_possible_tabletop_or_cartographic_scope"
            item["scope_marker"] = protected[native].get("scope_marker")
        else:
            disposition = "hold_insufficient_or_unresolved_funded_deliverable"
        item["disposition"] = disposition
        counts[disposition] += 1
        marks.append(json.dumps(item, ensure_ascii=False))
    for offset in range(0, len(marks), 400):
        name = f"ulule-compact-requests-{start+offset:04d}.ndjson.gz"
        rows = marks[offset:offset+400]
        content = gzip.compress(("\n".join(rows)+"\n").encode(),mtime=0)
        (directory/name).write_bytes(content)
        chunks.append({"file":name,"sha256":sha256(content).hexdigest(),
                       "first":start+offset,"last":start+offset+len(rows)-1})
    attempted = start - 1 + len(marks)
    accumulated = Counter(prior["queues"]["compact"]["dispositions"])
    accumulated.update(counts)
    queues = {"earlier": prior["queues"]["earlier"], "compact": {
        "queue_length":queue_length, "attempted":attempted,
        "next_position":attempted+1 if attempted < queue_length else None,
        "dispositions":accumulated, "interval_dispositions":counts,
        "interval_start":start, "interval_end":attempted,
        "source_snapshot_sha256":sha256(source.read_bytes()).hexdigest(),
    }}
    (directory/"retrieval-summary.json").write_text(json.dumps({
        "queues":queues,"request_ledger_chunks":chunks
    },ensure_ascii=False,indent=2)+"\n")


if __name__ == "__main__":
    main()
