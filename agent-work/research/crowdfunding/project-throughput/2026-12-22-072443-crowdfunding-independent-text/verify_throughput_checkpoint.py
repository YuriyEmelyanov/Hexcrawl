"""Reconcile a published run with its prior report and immutable campaign ledgers."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path


def read(root, relative):
    return json.loads((root / relative).read_bytes())


def reconcile(root, report):
    baseline = read(root, report["baseline_ref"])
    start = baseline["project_throughput"]["reviewed_unique"]
    accepted = {}
    canonical = {}
    current = start
    for ref in report["batch_refs"]:
        batch = read(root, ref)
        if batch["numerator_before"] != current:
            raise ValueError(f"{ref}: expected opening count {current}")
        rows = read(root, batch["refs"]["verdicts"])
        for row in rows:
            key = row["platform"], row["native_id"]
            if key in accepted:
                raise ValueError(f"duplicate campaign decision: {key}")
            if row["platform"] not in report["project_throughput"]["source_scope"]["platforms"]:
                raise ValueError(f"out-of-scope platform: {key}")
            if not (2010 <= row["launch_year"] <= 2026):
                raise ValueError(f"out-of-scope year: {key}")
            if not (row["status"].startswith(("H:", "W:")) and row["basis"]):
                raise ValueError(f"incomplete decision: {key}")
            route = row.get("canonical_url")
            if route:
                route_key = key[0], route.rstrip("/")
                if route_key in canonical and canonical[route_key] != key:
                    raise ValueError(f"conflicting campaign alias: {route_key}")
                canonical[route_key] = key
            accepted[key] = row
        for row in batch.get("reopened_pending", []):
            key = row["platform"], row["native_id"]
            if key not in accepted:
                raise ValueError(f"reopened campaign was never counted this run: {key}")
            del accepted[key]
        current = start + len(accepted)
        if batch["reviewed_unique"] != current:
            raise ValueError(f"{ref}: expected closing count {current}")
    annual = defaultdict(Counter)
    for row in accepted.values():
        annual[row["platform"]][str(row["launch_year"])] += 1
    annual = {name: dict(counts) for name, counts in annual.items()}
    if report["increment_by_platform_and_utc_launch_year"] != annual:
        raise ValueError("the annual increments do not reconcile with the decision keys")
    throughput = report["project_throughput"]
    if current != throughput["reviewed_unique"] or len(accepted) != throughput["new_reviewed_unique"]:
        raise ValueError("the published throughput does not reconcile with the ledgers")
    return {"opening_total": start, "new_unique": len(accepted), "closing_total": current, "annual_increment": annual}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", help="Repository-relative summary path")
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()
    print(json.dumps(reconcile(args.root, read(args.root, args.report)), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
