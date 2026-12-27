"""Preserve creator-backed campaign format verdicts alongside the batch classifier."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
references=json.loads(Path(sys.argv[2]).read_text())
cases={case["native_id"]:case for case in references["cases"]}
written=set()
with (folder/'ulule-verified-tabletop-scope-decisions.ndjson').open('w') as accepted, (
    folder/'ulule-publisher-scope-holds.ndjson'
).open('w') as held:
    for row in map(json.loads,(folder/'analysis-source.ndjson').open()):
        if row["native_id"] not in cases or row["status"]!="retrieved":
            continue
        source={k:v for k,v in row.items() if k not in ('campaign_description','campaign_uses')}
        evidence=cases[row["native_id"]]
        if evidence["reviewed_disposition"]=="excluded":
            decision=dict(source,status="excluded_verified_other_scope",
                          rule=evidence["review_rule"], publisher_proof=evidence)
            print(json.dumps(decision,ensure_ascii=False),file=accepted)
        else:
            decision=dict(source,status="hold_publisher_scope",scope_marker=evidence["scope_marker"],
                          publisher_proof=evidence)
            print(json.dumps(decision,ensure_ascii=False),file=held)
        written.add(row["native_id"])
assert written==cases.keys()
