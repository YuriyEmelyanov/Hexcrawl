"""Preserve original decision lineage and apply a stricter medium check."""
import json
from pathlib import Path
import re
import sys
from collections import Counter

out=Path(sys.argv[1])
registry=Path(sys.argv[2])
raw=list(map(json.loads,(out/"kickstarter-variant-decisions.ndjson").open()))
prior={}
known_statuses={"included_supporting_material","included","included_standalone","included_supplement","confirmed"}
known_lookups={x["native_id"] for x in raw}
for p in registry.glob("campaign-register-*.json"):
    for row in json.loads(p.read_text()).get("records",[]):
        native=row.get("native_id","")
        if row.get("platform")!="Kickstarter" or not str(native).isdigit() or int(native) not in known_lookups:
            continue
        seen=[obs for obs in row.get("observations",[]) if obs.get("source_status") in known_statuses]
        if seen:
            prior[int(native)]={"reconciled_use":row.get("reconciled_use"),"source":p.name,"references":seen}
digital_scope=re.compile(r"\b(?:compatible with|runs on|download on|a (?:video game|console) controller|"
                        r"physical controller|virtual reality training|"
                        r"(?:steam|nintendo switch) (?:release|key)|"
                        r"first.person (?:shooter|video game)|for (?:pc and mac|ios and android|xbox|ps4))\b",re.I)
ambiguous_media=re.compile(r"\b(?:playable novel|the novel you play|interactive story|"
                           r"board.game companion|tabletop game|game or book|mixed media|"
                           r"from a table.top game|based on a tabletop game)\b",re.I)
manual=json.loads((out/"manual-2020-cases.json").read_text())
accepted,holds=[],[]
audit=Counter()
for r in raw:
    n=r["native_id"]
    text=r["title"]+" "+r["pitch"]
    if n in prior:
        holds.append(dict(r,reason="earlier_source_evidence_same_native_campaign",prior_evidence=prior[n]))
        audit["prior_known_evidence"]+=1
    elif n in manual["reject_as_unclear"] or ambiguous_media.search(text):
        holds.append(dict(r,reason="explicit manual review holds a possibly mixed or incompletely described format"))
        audit["manual_scope_holds"]+=1
    elif r["rule"]=="X:explicit-digital-game" and not digital_scope.search(text):
        holds.append(dict(r,reason="digital game vocabulary does not establish the funded format"))
        audit["weak_digital_form_hold"]+=1
    else:
        accepted.append(r)
        audit["qualified"]+=1
for d in manual.get("verified_scope_decisions",[]):
    match=next((r for r in map(json.loads,(out/"creator-pitch-variant-holds.ndjson").open())
                if r["native_id"]==d["native_id"]),None)
    assert match is not None
    accepted.append(dict(match,**d))
    audit["manual_primary_scope_decisions"]+=1
with (out/"kickstarter-variant-decisions.ndjson").open("w") as w:
    for r in accepted:
        r.pop("reason",None)
        print(json.dumps(r,ensure_ascii=False),file=w)
with (out/"manual-variant-scope-holds.ndjson").open("w") as w:
    for r in holds:
        print(json.dumps(r,ensure_ascii=False),file=w)
# Keep the raw held ledger exclusive of manual decisions, which are now credited separately.
corrected={d["native_id"] for d in manual.get("verified_scope_decisions",[])}
if corrected:
    target=out/"creator-pitch-variant-holds.ndjson"
    remaining=[line for line in target.open() if json.loads(line)["native_id"] not in corrected]
    target.write_text("".join(remaining))
manual["audit_counts"]=dict(audit)
(out/"material-checks.json").write_text(json.dumps(manual,ensure_ascii=False,indent=2)+"\n")
