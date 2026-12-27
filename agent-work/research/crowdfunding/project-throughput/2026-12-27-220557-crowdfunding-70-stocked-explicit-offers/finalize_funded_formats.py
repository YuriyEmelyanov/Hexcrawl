"""Combine reproducible screening with the source-specific checks for unusual offers."""
from collections import Counter
import json
from pathlib import Path
import sys

def main(folder,*sources):
    manual = json.loads((folder/"material-checks.json").read_text())["campaign_scope_checks"]
    offers={r["native_id"]:r for r in map(json.loads,(folder/"explicit-format-candidates.ndjson").open())}
    docs = {}
    for path in sources:
        for index,row in enumerate(map(json.loads,path.open()),1):
            n=row["native_id"]
            if str(n) in manual and n not in offers:
                docs.setdefault(n,{**row,"source_frame":str(path),"source_frame_row":index})
    accepted=[]
    held=[]
    for n,r in {**offers,**docs}.items():
        if change:=manual.get(str(n)):
            r.update(change)
        elif r["rule"]=="archived_fixed_tabletop_competition" and not any(
                   word in (r["title"]+" "+r["pitch"]).lower() for word in ("game", "tabletop","card","trivia","bidding")):
            r["status"]="hold_inexact_game_format"
        if r["status"].startswith(("excluded","included")):
            accepted.append(r)
        else:
            held.append(r)
    for name,data in [("kickstarter-stocked-format-decisions.ndjson",accepted),("kickstarter-stocked-format-holds.ndjson",held)]:
        (folder/name).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in data))
    (folder/"format-finalization.json").write_text(json.dumps({
        "exact_decisions_before_final_replay":len(accepted),"scope_holds":len(held),
        "final_rules":Counter(r["rule"] for r in accepted),"manual_source_examples":len(manual)
    },indent=2)+"\n")
    print(len(accepted),len(held))
if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:]))
