"""Preserve original independently named offer results and hold conflicting variants."""
from collections import Counter
import json
from pathlib import Path
import sys

directory=Path(sys.argv[1])
passes=[
    ("declared-offers-raw.ndjson","declared-offer-holds.ndjson"),
    ("specific-offer-raw.ndjson","specific-offer-holds.ndjson"),
    ("named-product-raw.ndjson","kickstarter-named-product-holds.ndjson"),
]
results={}
holds={}
stats=Counter()
for positive, uncertain in passes:
    with (directory/positive).open() as source:
        for record in map(json.loads,source):
            records=results.setdefault(record["native_id"],[])
            records.append(record)
            stats[positive]+=1
    with (directory/uncertain).open() as source:
        for record in map(json.loads,source):
            holds.setdefault(record["native_id"],record)
            stats[uncertain]+=1

with (directory/"stocked-merged-raw.ndjson").open("w") as out:
    for key in sorted(results.keys() - holds.keys()):
        variants=results[key]
        first=variants[0]
        if len(variants)>1:
            first["additional_confirming_rules"]=[{
                "rule": row["rule"], "archive": row.get("source_capture") or row.get("archive_member"),
                "locator": row.get("source_line") or row.get("source_csv_line"),
            } for row in variants[1:]]
        print(json.dumps(first,ensure_ascii=False),file=out)
with (directory/"kickstarter-stocked-merged-holds.ndjson").open("w") as out:
    for key in sorted(holds):
        print(json.dumps(holds[key],ensure_ascii=False),file=out)

counts={"input_verdict_counts":dict(stats),"known_holds":len(holds),
        "merged_unique_before_manual_review":len(results.keys() - holds.keys()),
        "potentially_mixed_guard_conflicts":len(results.keys() & holds.keys())}
(directory/"stocked-merge-audit.json").write_text(json.dumps(counts,indent=2)+"\n")
print(json.dumps(counts,indent=2))
