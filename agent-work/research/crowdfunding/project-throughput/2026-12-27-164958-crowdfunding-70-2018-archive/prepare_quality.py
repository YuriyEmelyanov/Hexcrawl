"""Preserve original decision lineage and audit ambiguous scope candidates."""
import gzip
import json
from pathlib import Path
import sys
from collections import Counter

out=Path(sys.argv[1])
registry=Path(sys.argv[2])
assets=json.loads((out/"native-candidate-proof.json").read_text())
raw=list(map(json.loads,(out/"kickstarter-variant-decisions.ndjson").open()))
prior={}
known_statuses={"included_supporting_material","included","included_standalone","included_supplement","confirmed"}
known_lookups={1060393118,482860773}
known_lookups.update(x["native_id"] for x in raw)
for p in registry.glob("campaign-register-*.json"):
    for row in json.loads(p.read_text()).get("records",[]):
        native=row.get("native_id","")
        if row.get("platform")!="Kickstarter" or not str(native).isdigit() or int(native) not in known_lookups:
            continue
        seen=[obs for obs in row.get("observations",[]) if obs.get("source_status") in known_statuses]
        if seen:
            prior[int(native)]={"reconciled_use":row.get("reconciled_use"),"source":p.name,"references":seen}
ambiguous={
    1480961878:"The interactive book could contain procedures of interest. Need the publication or creator rules.",
    1156963576:"Multiformat science-fiction property with no single concrete deliverable established by this pitch.",
    981765238:"The broad geek-topic pitch does not establish a funded offer.",
    1881528156:"Potential board-game component expressly mentioned as one of the proposed formats.",
    1863171027:"Convention includes multiple media. Need its original funded programs and perks.",
    1381362208:"Fiction and a digital experience; check whether the project contains playable parallel material.",
    1513441707:"Performances are plausible but the pitch guard's match is only a comparison to video games.",
    1894361758:"The captured sentence ends mid-thought while describing an edition and game tie-in.",
}
accepted,holds=[],[]
audit=Counter()
for r in raw:
    n=r["native_id"]
    if n in prior:
        holds.append(dict(r,reason="earlier_source_evidence_same_native_campaign",prior_evidence=prior[n]))
        audit["prior_known_evidence"]+=1
    elif n in ambiguous:
        holds.append(dict(r,reason=ambiguous[n]))
        audit["manual_scope_holds"]+=1
    elif r["rule"]=="X:explicit-digital-game":
        accepted.append(dict(r,rule="manual_confirmed_digital_game_or_other_explicit_medium",
                             scope_basis="Reviewed creator pitch specifies an unrelated digital product, video-game device, reading work, or actual performance. The presence of game vocabulary alone was not used."))
        audit["manual_digital_medium_review"]+=1
    else:
        accepted.append(r)
        audit["other_qualified"]+=1
with (out/"kickstarter-variant-decisions.ndjson").open("w") as w:
    for r in accepted:
        print(json.dumps(r,ensure_ascii=False),file=w)
with (out/"manual-variant-scope-holds.ndjson").open("w") as w:
    for r in holds:
        print(json.dumps(r,ensure_ascii=False),file=w)

primary = {
  "status":"new_financial_corroboration_for_already_known_system_neutral_materials",
  "confirmed_regional_hex_signals_added_to_coverage":0,
  "numeric_effect_on_specific_game_rankings":None,
  "unit":"gross crowdfunding campaign sponsorships, not distinct people",
  "prior_registered_evidence": {str(n): prior[n] for n in (1060393118,482860773)},
  "confirmed_archived_campaigns":[r for r in assets if r["native_id"] in (1060393118,482860773)],
  "operation": "System-neutral printed sheets for placing and keying regional hexes. The larger sheets may be used for overland maps and the smaller pads can subdivide a larger hex. The publisher separately documents Little Hexes, a worked example with one keyed location per hex and adjacency details.",
  "original_sources":[
      "https://www.kickstarter.com/projects/1730454032/a4-numbered-hex-pad",
      "https://oubliettemagazine.blogspot.com/2013/",
      "https://oubliettemagazine.blogspot.com/2013/12/kickstarter-6-imminent.html",
      "https://www.squarehex.co.uk/collections/square-hex-pads/products/little-hexes-campaign-setting"
  ],
  "limitations":"187 sponsorships refer to two distinct original print campaigns. Little Hexes was also separately available as a pay-what-you-want release. No claim is made that all buyers received that scenario, and no title-specific sponsorship is inferred.",
  "manual_audit":dict(audit)
}
assert set(x["backers_count"] for x in primary["confirmed_archived_campaigns"])=={89,98}
(out/"material-checks.json").write_text(json.dumps(primary,ensure_ascii=False,indent=2)+"\n")
