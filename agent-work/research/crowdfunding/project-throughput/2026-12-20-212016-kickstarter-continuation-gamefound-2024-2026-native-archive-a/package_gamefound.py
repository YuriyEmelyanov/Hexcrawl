"""Reconcile Gamefound original campaign IDs and preserve withheld rows separately."""

from collections import Counter, defaultdict
from pathlib import Path
from hashlib import sha256
import gzip
import json
import sys

root = Path(__file__).parent
staging = root / "gamefound"
older = root.parent / "hx1725" / "gamefound-2021-23-ledger.json"


def pack(data, path):
    value = gzip.compress(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(),
                          mtime=0)
    path.write_bytes(value)
    return sha256(value).hexdigest()


def summarise(files, name):
    prior = {r["native_id"] for r in json.loads(older.read_text())}
    routes = set()
    group = defaultdict(list)
    unreviewed = []
    stats_rows = Counter()
    for file in files:
        with (staging / file).open() as stream:
            for line in stream:
                row = json.loads(line)
                key = row["native_route"]
                if key in routes:
                    raise ValueError(f"Duplicated raw route after resumption: {key}")
                routes.add(key)
                stats_rows[row["status"]] += 1
                if row.get("native_id") is None:
                    unreviewed.append(row)
                    continue
                if row["native_id"] in prior:
                    raise ValueError(f"Previously observed original native ID: {row['native_id']}")
                group[row["native_id"]].append(row)
    reviews = []
    by_year = defaultdict(Counter)
    aliases = {}
    for ident, matches in sorted(group.items()):
        years = {row["launch_year"] for row in matches}
        dates = {row["project"]["campaignStart"] for row in matches}
        if len(years) != 1 or len(dates) != 1:
            for row in matches:
                unreviewed.append({**row, "status": "U:original_start_conflict"})
            continue
        year, = years
        by_year[year]["verified_original_launches"] += 1
        if len(matches) > 1:
            aliases[ident] = [row["native_route"] for row in matches]
        decisions = [row for row in matches if row["status"].startswith("W:")]
        if decisions and all(row["status"].startswith("W:") for row in matches):
            decision = max(decisions, key=lambda row: row["capture"]["timestamp"])
            by_year[year]["reviewed"] += 1
            reviews.append(decision)
        else:
            by_year[year]["undecided_verified_launches"] += 1
            unreviewed.extend(matches)
    if len({r["native_id"] for r in reviews}) != len(reviews):
        raise ValueError("Verified native review checksum failed")
    stats = {
        "routes_examined": len(routes),
        "native_ids_with_confirmed_launch": sum(t["verified_original_launches"] for t in by_year.values()),
        "reviewed_total": len(reviews),
        "withheld_raw_rows": len(unreviewed),
        "by_utc_launch_year": by_year,
        "by_raw_status": stats_rows,
        "aliases_by_native_id": aliases,
        "reviewed_sha256": pack(reviews, staging / (name+"-reviewed.json.gz")),
        "withheld_sha256": pack(unreviewed, staging / (name+"-withheld.json.gz")),
    }
    return stats


if __name__ == "__main__":
    print(json.dumps(summarise(sys.argv[2:], sys.argv[1]), ensure_ascii=False))
