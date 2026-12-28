"""Promote unopened routes to an older original capture with better text availability."""
import argparse
from collections import Counter
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import re


def records(path):
    with path.open() as stream:
        return [json.loads(line) for line in stream if line.endswith("\n")]


def fingerprint(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def origin(row):
    return row["filename"], str(row["offset"]), str(row["length"])


def main(root, local, preserve):
    cursor = local / "overlap-cursor.ndjson"
    audit_path = local / "selection-audit.json"
    initial = fingerprint(cursor)
    selected = records(cursor)
    positions = {
        row["route"]: idx for idx, row in enumerate(selected)
        if idx >= preserve and row["collection"].startswith("CC-MAIN-2020-")
    }
    previous_origins = set()
    for path in root.glob("next[0-9][0-9]/original-warcs-*.ndjson"):
        with path.open() as stream:
            for line in stream:
                if not line.endswith("\n"):
                    continue
                row = json.loads(line)
                if row.get("route") in positions:
                    previous_origins.add(origin(row))
    hits = {}
    for path in sorted((local / "fresh-cdx").glob("*-captures.ndjson")):
        with path.open() as stream:
            for line in stream:
                if not line.endswith("\n"):
                    continue
                row = json.loads(line)
                idx = positions.get(row["route"])
                if idx is None or row["mime"] == "warc/revisit" or origin(row) in previous_origins:
                    continue
                priority = row["suffix"] == "description", row["suffix"] == "", row["timestamp"]
                if idx not in hits or priority > hits[idx][0]:
                    hits[idx] = priority, row
    locked = [
        int(match.group(1))
        for path in local.glob("original-warcs-*.ndjson")
        if (match := re.fullmatch(r"original-warcs-\d+-(\d+)[.]ndjson", path.name))
    ]
    preserve = max([preserve, *locked])
    changes = []
    for idx, (_, new) in sorted(hits.items()):
        if idx < preserve:
            continue
        old = selected[idx]
        assert old["route"] == new["route"]
        selected[idx] = {**new, "frame_native_id": old.get("frame_native_id")}
        changes.append({"position": idx, "native_hint": old.get("frame_native_id"),
                        "route": old["route"], "before": old, "after": selected[idx]})
    assert fingerprint(cursor) == initial
    unchanged = cursor.with_suffix(".tmp")
    with unchanged.open("w") as stream:
        for record in selected:
            print(json.dumps(record, ensure_ascii=False), file=stream)
    unchanged.replace(cursor)
    if changes:
        evidence = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in changes).encode()
        (local / "alternate-richer-capture-choices.ndjson.gz").write_bytes(gzip.compress(evidence, mtime=0))
    audit = json.loads(audit_path.read_text())
    audit["alternate_original_versions"] = {
        "previous_queue_sha256": initial, "positions_protected": preserve,
        "promoted": len(changes),
        "from_collections": dict(Counter(r["before"]["collection"] for r in changes)),
        "to_collections": dict(Counter(r["after"]["collection"] for r in changes)),
    }
    audit["selected_sha256"] = fingerprint(cursor)
    audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
    print(audit["alternate_original_versions"], flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("root", type=Path)
    cli.add_argument("local", type=Path)
    cli.add_argument("--preserve", required=True, type=int)
    args = cli.parse_args()
    main(args.root, args.local, args.preserve)
