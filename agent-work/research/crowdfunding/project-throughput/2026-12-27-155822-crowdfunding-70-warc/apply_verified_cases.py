"""Turn independently checked campaign records into scoped research decisions."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
data=json.loads((folder/"material-checks.json").read_text())
cases={case["native_id"]:case for case in data["cases"] if case["disposition"]!="hold"}
fields=("platform","native_id","canonical_url","launch_utc","launch_year",
        "title","outcome_as_reported","source_url","source_locator","archive_plan",
        "archive_plan_position","source_category","index")
written=set()
with (folder/"kickstarter-verified-scope-decisions.ndjson").open("w") as stream:
    for row in map(json.loads,(folder/"full-source.ndjson").open()):
        if row.get("reason") or row["native_id"] not in cases:
            continue
        evidence=cases[row["native_id"]]
        source={key:row[key] for key in fields if key in row}
        status="included_verified_regional_scope" if evidence["disposition"]=="included" else "excluded_verified_other_scope"
        print(json.dumps(dict(source,status=status,rule=evidence["rule"],scope_evidence=evidence),
                         ensure_ascii=False),file=stream)
        written.add(row["native_id"])
if written!=cases.keys():
    raise ValueError(f"No original archival identity for manual verdict(s): {cases.keys()-written}")
