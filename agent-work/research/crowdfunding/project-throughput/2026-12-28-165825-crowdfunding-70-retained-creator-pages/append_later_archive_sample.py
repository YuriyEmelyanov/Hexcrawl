"""Append a small distinct sample from later captures to measure author-body availability."""
from collections import defaultdict
from hashlib import file_digest
import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path)
    parser.add_argument("--per-collection", type=int, default=24)
    parser.add_argument("--exact-hints-only", action="store_true")
    args = parser.parse_args()
    root = args.work
    active = root / "overlap-cursor.ndjson"
    later = root / "compare-untouched"
    crosswalk = json.loads((later / "stock-route-crosswalk.json").read_text())
    with active.open() as stream:
        queue = list(map(json.loads, stream))
    if not args.exact_hints_only:
        assert len(queue) == 6049
    seen_routes = {row["route"] for row in queue}
    seen_ids = {row["frame_native_id"] for row in queue if row.get("frame_native_id")}
    with (root / "unstarted-comparison-queue.ndjson").open() as stream:
        for row in map(json.loads, stream):
            seen_routes.add(row["route"])
            if row.get("frame_native_id"):
                seen_ids.add(row["frame_native_id"])
    for file in root.glob("original-warcs-*.ndjson"):
        with file.open() as stream:
            seen_ids.update(row["native_id"] for row in (json.loads(line) for line in stream if line.endswith("\n"))
                            if row.get("native_id"))
    by_collection = defaultdict(list)
    with (later / "overlap-cursor.ndjson").open() as stream:
        for row in map(json.loads, stream):
            if row["collection"] < "CC-MAIN-2020":
                continue
            match = crosswalk.get(row["route"], {})
            if match.get("status") in {"already_credited", "native_route_conflict"}:
                continue
            native = match.get("native_id") or row.get("frame_native_id")
            if args.exact_hints_only and not native:
                continue
            if row["route"] not in seen_routes and native not in seen_ids:
                by_collection[row["collection"]].append({**row, "frame_native_id": native})
    counts, chosen = {}, []
    for group, rows in sorted(by_collection.items()):
        selected = []
        rows.sort(key=lambda row: (row["suffix"] != "description", not bool(row.get("frame_native_id")), row["route"]))
        for row in rows:
            native = row.get("frame_native_id")
            if native in seen_ids:
                continue
            selected.append(row)
            if native:
                seen_ids.add(native)
            if len(selected) == args.per_collection:
                break
        counts[group] = {
            "eligible_after_route_comparison": len(rows),
            "selected": len(selected),
            "with_exact_native_hint": sum(bool(row["frame_native_id"]) for row in selected),
        }
        chosen.extend(selected)
    before = len(queue)
    queue.extend(chosen)
    temporary = active.with_suffix(".tmp")
    with temporary.open("w") as stream:
        for row in queue:
            print(json.dumps(row, ensure_ascii=False), file=stream)
    temporary.replace(active)
    audit_path = root / "selection-audit.json"
    audit = json.loads(audit_path.read_text())
    with active.open("rb") as stream:
        audit["selected_sha256"] = file_digest(stream, "sha256").hexdigest()
    audit["selected"] = len(queue)
    audit["selected_exact_hints"] = sum(bool(row.get("frame_native_id")) for row in queue)
    key = "later_known_native_batch" if args.exact_hints_only else "later_archive_sample"
    audit[key] = {"start_position": before, "end_position": len(queue), "by_collection": counts}
    audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
    print(audit[key], flush=True)


if __name__ == "__main__":
    main()
