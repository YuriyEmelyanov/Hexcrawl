import collections
import hashlib
import json
import pathlib
import sys

folder = pathlib.Path(sys.argv[1])
expected = json.loads(pathlib.Path(sys.argv[2]).read_text())

def write(name, data):
    (folder / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")

ids = {}
unavailable = set()
leaves, windows = [], []
errors = collections.Counter()
unattempted = []
for w in expected:
    low, high = w["from_epoch"], w["to_epoch_exclusive"]
    path = folder / f"{low}.json"
    if not path.exists():
        unattempted.append(w)
        continue
    raw = path.read_bytes()
    item = json.loads(raw)
    assert (item["lo"], item["hi"]) == (low, high)
    window_ids = set()
    for row in item["rows"]:
        i, t = row["id"], row["created_utc"]
        assert low <= t < high and i not in ids
        ids[i] = t
        window_ids.add(i)
        if row.get("body") in [None, "", "[removed]", "[deleted]"]:
            unavailable.add(i)
    cursor = low
    for leaf in item["leaves"]:
        assert leaf["from_epoch"] == cursor and leaf["to_epoch_exclusive"] <= high
        cursor = leaf["to_epoch_exclusive"]
        common = {k: leaf[k] for k in ("from_epoch", "to_epoch_exclusive", "asc", "desc", "verified")}
        common["union_count"] = len(leaf["ids"])
        assert set(leaf["ids"]) <= window_ids
        common["id_set_sha256"] = hashlib.sha256("\n".join(leaf["ids"]).encode()).hexdigest()
        for k in ("errors", "asc_only", "desc_only", "prior_or_current_ids_not_reproduced"):
            if leaf[k]:
                common[k] = leaf[k]
        errors.update(leaf["errors"].values())
        leaves.append(common)
    assert cursor == high
    windows.append({"from_epoch": low, "to_epoch_exclusive": high,
                    "digest": hashlib.sha256(raw).hexdigest(), "fetched_ids": len(window_ids),
                    "first_pass": [{k: x[k] for k in ("from_epoch", "to_epoch_exclusive", "asc", "desc", "errors")}
                                   for x in item["attempts"]]})

exact_open = [{"from_epoch": x["from_epoch"], "to_epoch_exclusive": x["to_epoch_exclusive"]}
              for x in leaves if not x["verified"]]
duration = lambda w: w["to_epoch_exclusive"] - w["from_epoch"]
attempted_seconds = sum(map(duration, windows))
verified_seconds = sum(duration(x) for x in leaves if x["verified"])
assert attempted_seconds == verified_seconds + sum(map(duration, exact_open))
verified_ids = sum(x["union_count"] for x in leaves if x["verified"])
write("id-ledger", {"schema_version": 1, "ids_to_utc_epoch": dict(sorted(ids.items())),
                    "unavailable_text_ids": sorted(unavailable)})
write("interval-ledger", {"schema_version": 1, "initial_requests": windows, "archive_leaves": leaves})
planned_stop = expected[-1]["to_epoch_exclusive"]
processed_stop = max((w["to_epoch_exclusive"] for w in windows), default=expected[0]["from_epoch"])
trailing_unattempted = {"from_epoch": processed_stop, "to_epoch_exclusive": planned_stop} if processed_stop < planned_stop else None
unattempted = [w for w in unattempted if w["from_epoch"] < processed_stop]
write("stats", {"expected_requests": len(expected), "initial_windows_attempted": len(windows),
                "unattempted": unattempted, "trailing_unattempted": trailing_unattempted,
                "records": len(ids), "verified_records": verified_ids,
                "unavailable_text": len(unavailable), "verified_windows": sum(x["verified"] for x in leaves),
                "attempted_seconds": attempted_seconds, "verified_seconds": verified_seconds,
                "exact_open": exact_open, "observed_errors": dict(errors),
                "start_epoch": expected[0]["from_epoch"], "stop_epoch": processed_stop, "planned_stop_epoch": planned_stop})
