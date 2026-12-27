"""Write identity, retrieval proof and source dispositions without full-text duplication."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys


def main():
    directory = Path(sys.argv[1])
    decisions = {r["native_id"] for p in directory.glob("ulule-*-decisions.ndjson")
                 for r in map(json.loads, p.open())}
    protected = {r["native_id"]: r for p in directory.glob("ulule-*-holds.ndjson")
                 for r in map(json.loads, p.open())}
    stats = {}
    chunks = []
    statuses = ("native_id", "queue_position", "status", "source_url", "http",
                "curl_exit", "error_type", "body_hash", "source_fields", "language")
    for label, fn, total in (
        ("earlier", "ulule-held-source.ndjson", 352),
        ("compact", "ulule-expanded-source.ndjson", 8843),
    ):
        data = (directory / fn).read_bytes()
        rows = data.splitlines(keepends=True)
        if rows and not rows[-1].endswith(b"\n"):
            rows.pop()
        seen = set()
        dispositions = Counter()
        marks = []
        for position, line in enumerate(rows, 1):
            row = json.loads(line)
            native = row["native_id"]
            assert native not in seen and row.get("queue_position", position) == position
            seen.add(native)
            item = {key: row[key] for key in statuses if key in row}
            if native in decisions:
                disposition = "reviewed_new"
            elif native in protected:
                disposition = "hold_possible_tabletop_or_cartographic_scope"
                item["scope_marker"] = protected[native].get("scope_marker")
            elif row.get("status") != "retrieved":
                disposition = row.get("status", "unavailable")
            else:
                disposition = "hold_insufficient_or_unresolved_funded_deliverable"
            item.update(queue_position=position, disposition=disposition)
            dispositions[disposition] += 1
            marks.append(json.dumps(item, ensure_ascii=False))
        for start in range(0, len(marks), 400):
            filename = f"ulule-{label}-requests-{start+1:04d}.ndjson.gz"
            compressed = gzip.compress(("\n".join(marks[start:start+400])+"\n").encode(),mtime=0)
            (directory/filename).write_bytes(compressed)
            chunks.append({"file":filename,"sha256":sha256(compressed).hexdigest(),
                           "first":start+1,"last":start+len(marks[start:start+400])})
        stats[label] = {"queue_length":total,"attempted":len(marks),
                        "next_position":len(marks)+1 if len(marks)<total else None,
                        "source_snapshot_sha256":sha256(b"".join(rows)).hexdigest(),
                        "dispositions":dispositions}
    (directory/"retrieval-summary.json").write_text(json.dumps({
        "queues":stats,"request_ledger_chunks":chunks
    },ensure_ascii=False,indent=2)+"\n")


if __name__ == "__main__":
    main()
