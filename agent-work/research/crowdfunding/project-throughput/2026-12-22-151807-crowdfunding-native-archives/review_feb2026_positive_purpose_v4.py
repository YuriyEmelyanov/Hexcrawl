"""Revisit only open campaign keys using explicit independent funded offers."""
import argparse
from collections import Counter, defaultdict
import csv
import json
from pathlib import Path

from review_creator_offer_v4 import rule
from review_feb2026_native_snapshot import original_rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prior", type=Path, required=True)
    parser.add_argument("--pending", type=Path, nargs="+", required=True)
    parser.add_argument("--inputs", type=Path, nargs="+", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    closed = set(json.loads(args.prior.read_text()))
    open_keys = {
        int(key)
        for path in args.pending
        for key, _, _, why in json.loads(path.read_text())["pending"]
        if why in {"independent_funded_product_unresolved", "still_needs_affirmative_offer_evidence"} and int(key) not in closed
    }
    data = defaultdict(list)
    all_routes = defaultdict(set)
    for row in original_rows({}, args.inputs, Counter()):
        all_routes[row[5]].add(row[0])
        if row[0] in open_keys:
            data[row[0]].append(row)
    resolved = []
    pending = []
    audit = []
    for key, records in data.items():
        first = records[0]
        decisions = {rule(r[1], r[6], r[3]) for r in records}
        identity = {(r[1], r[2], r[5]) for r in records}
        if len(decisions) != 1 or len(identity) != 1 or len(all_routes[first[5]]) != 1:
            pending.append([key, first[7], first[8], "original_pitch_or_identity_conflict"])
            continue
        status, basis = decisions.pop()
        if not status:
            pending.append([key, first[7], first[8], "still_needs_affirmative_offer_evidence"])
            continue
        _, title, date, category, outcome, route, pitch, source, line = first
        resolved.append({
            "platform":"Kickstarter", "native_id":key, "title":title,
            "launch_year":date.year, "launch_utc":date.isoformat().replace("+00:00","Z"),
            "status":status, "basis":"Original creator offers an identifiable independent deliverable ("+basis+").",
            "source_url":f"{source}#L{line}", "source_locator":{"physical_csv_line":line},
            "canonical_url":route, "archived_category":category, "outcome_as_reported":outcome,
        })
        audit.append([key,pitch])
    output = {"counts":{"eligible_open_native_keys":len(open_keys),"rejoined_original_keys":len(data)},
              "rows":resolved,"pending":pending,"audit":audit}
    args.output.write_text(json.dumps(output,ensure_ascii=False))
    print(output["counts"],len(resolved),len(pending))


if __name__ == "__main__":
    csv.field_size_limit(3 * 1024 * 1024)
    main()
