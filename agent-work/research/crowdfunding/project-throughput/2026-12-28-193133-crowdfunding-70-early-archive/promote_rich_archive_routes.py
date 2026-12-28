"""Promote untried older original captures ahead of sparse later-archive locators."""
from hashlib import file_digest
import json
from pathlib import Path
import sys


def rows(path):
    with path.open() as stream:
        return [json.loads(line) for line in stream if line.endswith("\n")]


def save_rows(path, records):
    temp = path.with_suffix(".tmp")
    temp.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in records))
    temp.replace(path)


def sha(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def promote(root, protected_positions, additional_positions=0):
    active = root / "overlap-cursor.ndjson"
    audit_path = root / "selection-audit.json"
    future_file = root / "unstarted-comparison-queue.ndjson"
    alternate = root / "compare-untouched" / "overlap-cursor.ndjson"
    crosswalk = json.loads((root / "compare-untouched" / "stock-route-crosswalk.json").read_text())
    selected = rows(active)
    candidates = rows(alternate)
    earlier = rows(future_file)
    open_routes = {row["route"] for row in selected + earlier}
    seen_natives = {row.get("frame_native_id") for row in selected + earlier if row.get("frame_native_id")}
    for path in root.glob("original-warcs-*.ndjson"):
        seen_natives.update(row["native_id"] for row in rows(path) if row.get("native_id"))
    first_sparse = next((i for i, row in enumerate(selected) if row["collection"] >= "CC-MAIN-2020"), len(selected))
    cut = max(protected_positions, first_sparse)
    if cut >= len(selected):
        raise SystemExit("All replaceable positions are already protected.")
    replaceable = len(selected) - cut
    candidates.sort(key=lambda row: (
        not bool(crosswalk.get(row["route"], {}).get("native_id") or row.get("frame_native_id")),
        row["suffix"] != "description", row["suffix"] == "rewards", row["route"]
    ))
    chosen = []
    remaining = []
    for row in candidates:
        match = crosswalk.get(row["route"], {})
        native = match.get("native_id") or row.get("frame_native_id")
        if (row["collection"] >= "CC-MAIN-2020" or row["route"] in open_routes
                or native in seen_natives or match.get("status") in {"already_credited","native_route_conflict"}
                or len(chosen) >= replaceable + additional_positions):
            remaining.append(row)
            continue
        chosen.append({**row,"frame_native_id":native})
        open_routes.add(row["route"])
        if native is not None:
            seen_natives.add(native)
    if not chosen:
        print({"promoted":0})
        return
    initial_sha = sha(active)
    replaced = min(len(chosen), replaceable)
    displaced = selected[len(selected)-replaced:]
    current = selected[:cut] + chosen[:replaced] + selected[cut:len(selected)-replaced] + chosen[replaced:]
    assert len(current) == len(selected) + len(chosen) - replaced and current[:cut] == selected[:cut]
    save_rows(active, current)
    save_rows(future_file, earlier + displaced)
    save_rows(alternate, remaining)
    audit = json.loads(audit_path.read_text())
    audit["selected"] = len(current)
    audit["selected_sha256"] = sha(active)
    audit["selected_exact_hints"] = sum(bool(row.get("frame_native_id")) for row in current)
    audit["promotion"] = {
        "original_selected_sha256": initial_sha, "unchanged_positions": cut,
        "promoted_rich_source_routes": replaced, "displaced_to_unstarted": len(displaced),
        "new_selected_after_initial_limit": len(chosen) - replaced,
        "displaced_queue_sha256": sha(future_file),
    }
    audit_path.write_text(json.dumps(audit,indent=2)+"\n")
    print(audit["promotion"],flush=True)

if __name__ == "__main__":
    promote(Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 0)
