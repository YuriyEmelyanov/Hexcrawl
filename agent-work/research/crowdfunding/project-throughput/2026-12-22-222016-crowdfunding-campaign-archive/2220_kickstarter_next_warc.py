"""Replay distinct campaign captures from previously saved Kickstarter index joins."""

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
import json
from pathlib import Path

restore = import_module("2120_kickstarter_warc_restore")
workspace = Path(__file__).parent


def build_queue():
    known_files = (
        "2016-xridge-closed.json", "1917-ks-current-native-ids.json",
        "2016-existing-native-keys.json", "2016-affirmative-prior.json",
        "r3-prior-run-decision-keys.json", "r4-current-decided.json",
        "r4-initial-adjudication-keys.json",
    )
    skip = {int(key) for name in known_files
            for key in json.loads((workspace / name).read_text())}
    skip.update(json.loads((workspace.parent / "run072443-known-closed-ks.json").read_text()))
    skip.update(row[3] for row in json.loads((workspace / "r3-warc-queue.json").read_text()))
    skip.update(row["native_id"] for row in json.loads(
        (workspace / "stage2016-technology-queue.json").read_text()))

    captures = defaultdict(list)
    for collection in ("extra_warc", "recent_warc"):
        index_file = workspace.parent / f"run072443-{collection}-pending-cursor.json"
        grouped = json.loads(index_file.read_text())["by_reason"]
        pending = set(grouped["original_index_preview_unavailable_or_different_route"])
        pending.update(grouped["usable_date_but_product_not_resolved_by_this_pass"])
        pending -= skip
        lines = json.loads((workspace.parent / f"{collection}.json").read_text())
        for position, (native_id, year, route, locator) in enumerate(lines):
            if native_id in pending and 2010 <= year <= 2026 and locator.get("filename"):
                captures[native_id].append((year, collection, position, native_id, route, locator))

    result = []
    conflicts = []
    for native_id, versions in captures.items():
        if len({(row[0], row[4]) for row in versions}) != 1:
            conflicts.append(native_id)
            continue
        result.append(min(versions, key=lambda row: (row[5]["timestamp"], row[1], row[2])))
    result.sort(key=lambda row: (row[0], row[3]))
    return result, sorted(conflicts)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("queue", type=Path)
    parser.add_argument("--build", action="store_true")
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--end", type=int)
    parser.add_argument("--destination", type=Path)
    parser.add_argument("--workers", type=int, default=12)
    args = parser.parse_args()
    if args.build:
        rows, conflicts = build_queue()
        args.queue.write_text(json.dumps(rows, ensure_ascii=False))
        print(json.dumps({"queue_size": len(rows), "by_launch_year": Counter(row[0] for row in rows),
                          "conflicting_native_ids": conflicts}), flush=True)
        return
    with args.destination.open("w", encoding="utf-8") as output:
        rows = json.loads(args.queue.read_text())
        end = args.end if args.end is not None else len(rows)
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            for result in pool.map(restore.extract, enumerate(rows[args.start:end], args.start)):
                print(json.dumps(result, ensure_ascii=False), file=output, flush=True)


if __name__ == "__main__":
    main()
