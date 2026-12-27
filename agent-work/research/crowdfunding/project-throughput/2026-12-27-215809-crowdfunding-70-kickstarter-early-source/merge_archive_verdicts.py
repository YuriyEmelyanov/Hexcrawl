"""Combine independent original-pitch rule matches and exact human scope checks."""
from collections import Counter
import json
from pathlib import Path
import sys

def main(folder):
    archive=folder/"archive"
    eligible={}
    holds={}
    counts=Counter()
    for name in (
        "material-raw.ndjson","declared-offers-raw.ndjson",
        "specific-offer-raw.ndjson","named-product-raw.ndjson",
        "original-function-candidates.ndjson","legacy-original-positive.ndjson","fixed-campaign-offers.ndjson",
    ):
        for row in map(json.loads,(archive/name).open()):
            key=str(row["native_id"])
            eligible.setdefault(key,row)
            counts[name]+=1
    for name in (
        "kickstarter-material-raw-holds.ndjson","declared-offer-holds.ndjson",
        "specific-offer-holds.ndjson","kickstarter-named-product-holds.ndjson","scope-candidates.ndjson",
    ):
        for row in map(json.loads,(archive/name).open()):
            key=str(row["native_id"])
            holds.setdefault(key,row)
            counts[name]+=1
    fixes=folder/"material-checks.json"
    overrides=json.loads(fixes.read_text()).get("campaign_scope_checks",{}) if fixes.exists() else {}
    for key in overrides:
        if key in eligible or key in holds:
            continue
        row=next(row for row in map(json.loads,(archive/"variant-screen-input.ndjson").open())
                 if str(row["native_id"])==key)
        holds[key]=row
    accept_count=0; hold_count=0
    with (folder/"kickstarter-early-stock-decisions.ndjson").open("w") as out, (
        folder/"kickstarter-early-stock-holds.ndjson").open("w") as stop:
        for key in sorted(eligible.keys() | holds.keys()):
            row=(eligible.get(key) or holds[key]).copy()
            correction=overrides.get(key)
            if correction and correction.get("status","").startswith(("excluded","included")):
                row.update(correction)
                save_to=out
            elif correction or key in holds:
                row.update(correction or {"status":"hold_possible_mixed_or_target_scope"})
                save_to=stop
            else:
                save_to=out
            print(json.dumps(row,ensure_ascii=False),file=save_to)
            if save_to is out:
                accept_count+=1
            else:
                hold_count+=1
    audit={**counts,"distinct_screen_matches":len(eligible),"final_decisions":accept_count,"final_holds":hold_count}
    (folder/"archive-merge-audit.json").write_text(json.dumps(audit,indent=2)+"\n")
    print(json.dumps(audit))

if __name__=="__main__":
    main(Path(sys.argv[1]))
