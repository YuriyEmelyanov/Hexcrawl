"""Find already captured originals disjoint from recorded credit and the current cohort."""

import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
from urllib.parse import urlsplit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("current", type=Path)
parser.add_argument("history", type=Path)
parser.add_argument("originals", type=Path)
args = parser.parse_args()
read = lambda file: json.loads(file.read_text())
with gzip.open(args.history / "population-rebuilt.ndjson.gz", "rt") as source:
    known = {row["native_id"]: row for line in source if (row := json.loads(line))}
current = {row["native_id"] for row in read(args.current / "inventory.json")}
credited = set(read(args.current / "prior-cohort-credits.json")) | set(read(args.history / "population-credit-raw.json"))
quarantine = set(read(args.current / "review-inputs.json")["past_named_quarantine_routes"])
candidate = {}
source_status = {}
for path in sorted(args.originals.glob("live*/captures.ndjson")):
    tally = Counter()
    with path.open() as source:
        for index, line in enumerate(source, 1):
            row = json.loads(line)
            native = row["native_id"]
            if native not in known:
                tally["not_known"] += 1
                continue
            if native in credited or native in current:
                tally["not_eligible_for_separate_stage"] += 1
                continue
            launch = known[native]
            route = urlsplit(launch["canonical_url"]).path.strip("/").casefold()
            if route in quarantine or launch["launch_utc"][:4] == "2010":
                tally["historical_quarantine"] += 1
                continue
            if row.get("http_status") != 200 or row.get("failure"):
                tally["transport_or_identity_error"] += 1
                continue
            if native in candidate:
                tally["duplicate_source_receipt"] += 1
                continue
            candidate[native] = [str(path), index, row["body_sha256"]]
            tally["eligible_originals"] += 1
            tally["has_story"] += bool(row["fields"]["description"]["paragraphs"])
            tally["has_budget"] += bool(row["fields"]["description_funding"]["paragraphs"])
    source_status[str(path)] = dict(tally)
report = {"candidate_count":len(candidate),"unique_guard_verified":len(credited),
          "other_open_cohort_excluded":len(current),"exact_reuse_source_receipts":candidate,"sources":source_status}
print(json.dumps(report, ensure_ascii=False, separators=(",",":")))
