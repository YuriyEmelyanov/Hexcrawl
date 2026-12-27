"""Write confirmed tracker verdicts after positive-screen review and specific primary checks."""
from collections import Counter
import json
from pathlib import Path
import sys

def read_ndjson(path):
    with path.open() as f:
        return list(map(json.loads,f))

def main(folder):
    provis=read_ndjson(folder/"startmen-provisional-decisions.ndjson")
    checks=json.loads((folder/"manual-source-checks.json").read_text())
    qa=json.loads((folder/"scope-qa.json").read_text())
    approved=set(qa["approved_tracker_ids"])
    by_route={}
    for row in provis:
        if row["tracker_id"] in approved:
            row.update(qa.get("corrected_funded_work",{}).get(str(row["tracker_id"]),{}))
            by_route[(row["platform"],row["native_id"])]=row
    for row in read_ndjson(folder/"manually-read-original.ndjson"):
        manual=checks["specific_route_decisions"][str(row["tracker_id"])]
        native_id=manual["native_id"]
        key=(row["platform"],native_id)
        by_route[key]=dict(row,native_id=native_id,identity_kind="official_campaign_permalink",
                           status="excluded_verified_non_target_offer",
                           rule=manual["rule"],
                           source_validation=manual,launch_period_lower_bound="2012-08-21",
                           launch_period_upper_bound=manual["launch_period_upper_bound"],
                           launch_time_precision="in_scope_interval")
    counts=Counter(p for p,_ in by_route)
    for platform,slug in (("Planeta.ru","planeta"),("Boomstarter","boomstarter")):
        path=folder/f"{slug}-startmen-decisions.ndjson"
        with path.open("w") as file:
            for (p,_),row in by_route.items():
                if p==platform:
                    print(json.dumps(row,ensure_ascii=False),file=file)
        if not counts[platform]:
            path.unlink()
    print(json.dumps(dict(counts),ensure_ascii=False))

if __name__=="__main__":
    main(Path(sys.argv[1]))
