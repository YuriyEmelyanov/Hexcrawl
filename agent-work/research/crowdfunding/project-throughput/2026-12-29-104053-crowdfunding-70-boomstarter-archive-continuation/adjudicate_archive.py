"""Reproduce the Boomstarter archive continuation against the previous decision union."""
import argparse
import base64
from collections import Counter
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from native_archive import route
from creator_witness import ALIAS, ROLE, MIX
from story_witness import story_evidence
from deliverable_witness import declared_deliverable
from funded_activity import funded_activity
from explicit_original import evidence as exact_original_evidence
from title_witness import paired
from original_scope_extra import specific_funded_output

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--preview",action="store_true")
a=parser.parse_args()
root=Path(__file__).parent
before=Path("batch102")
roster={x["native_id"]:x for x in map(json.loads,(root/"adjudication-roster.ndjson").open())}
inherited_credits=set(json.loads(Path("batch108/credited-ids.json").read_text()))
previous_open=set(json.loads(Path("batch108/next-native-ids.json").read_text()))
holds={i:roster[i]["current_hold"] for i in previous_open}
assert inherited_credits.isdisjoint(holds)
assert set(roster)==previous_open|inherited_credits
success_path=root/"successful-native-join.ndjson"
success={r["native_id"]:r for r in map(json.loads,success_path.open())} if success_path.exists() else {}
assert not success.keys() & roster.keys()
roster.update(success)
holds.update({i:r["current_hold"] for i,r in success.items()})
novel_path=root/"new-population.ndjson"
novel={x["native_id"]:x for x in map(json.loads,novel_path.open())} if novel_path.exists() else {}
assert not novel.keys() & roster.keys()
for i,row in novel.items():
    roster[i]=dict(row,cohort="new_named_fixed_deadline_launch",
        current_hold="creator_short_text_insufficient_or_conflicting",creator_frames=[],
        population_url=row["creditless_archived_original_ref"],population_source="population-update.json",
        population_outcome=row["outcome_evidence"],population_launch_proof="direct archived native project with final dated below-goal status")
    holds[i]=roster[i]["current_hold"]

prior=set()
for stage,name in [(77,"credit-ids.json"),*((n,"credited-ids.json") for n in (77,79,80,81,82,83,88,93,99,102,108))]:
    ids=set(json.loads(Path(f"batch{stage}",name).read_text()))
    assert not prior & ids
    prior |= ids
assert len(prior)==7967 and not prior & holds.keys()
manual={}
if (root/"manual.tsv").exists():
    for ident,label,evidence in csv.reader((root/"manual.tsv").open(),delimiter="\t"):
        assert int(ident) not in manual
        manual[int(ident)]=(label,evidence)
rules_reviewed={}
with (root/"rules-reviewed.tsv").open() as f:
    for ident,label,evidence in csv.reader(f,delimiter="\t"):
        assert int(ident) not in rules_reviewed
        rules_reviewed[int(ident)]=(label,evidence)
mirror_reviewed={}
with (root/"mirror-reviewed.tsv").open() as f:
    for ident,label,evidence in csv.reader(f,delimiter="\t"):
        assert int(ident) not in mirror_reviewed
        mirror_reviewed[int(ident)]=(label,evidence)
blocked_aliases=set()
if (root/"alias-blocks.tsv").exists():
    blocked_aliases={int(r[0]) for r in csv.reader((root/"alias-blocks.tsv").open(),delimiter="\t") if r}

def normal(text):
    return " ".join(re.findall(r"\w+",text.casefold().replace("ё","е")))

def read_rows(name):
    f=root/name
    if not f.exists():
        return []
    return list(map(json.loads,f.open()))

def alias_clear(ident):
    return ident not in blocked_aliases and holds[ident] in {
        "creator_short_text_insufficient_or_conflicting","tabletop_mixed_or_alias_recheck"}

def origin_receipt(x):
    return {k:x[k] for k in ("collection","capture_timestamp","url","warc_target","filename",
                             "offset","length","index_row","index_receipt","body_sha256")}

direct=read_rows("originals.ndjson")+read_rows("success-originals.ndjson")
tracker=read_rows("tracker.ndjson")
scanned={}
for row in direct:
    ident=row["expected_native_id"]
    if ident not in holds or (ident in success and row.get("outcome_evidence")!="successful"):
        continue
    entry=roster[ident]
    if row.get("status")!="ready_to_review" or row.get("native_id")!=ident:
        continue
    if route(row["canonical_url"])!=route(entry["canonical_url"]) or normal(row["title"])!=normal(entry["title"]):
        continue
    old=scanned.get(ident)
    if old is None or (row.get("story_chars",0),row["capture_timestamp"])>(old.get("story_chars",0),old["capture_timestamp"]):
        scanned[ident]=row
tracker_join={}
tracker_alias_pending=[]
for row in tracker:
    clues=row.get("platform_asset_id_candidates",[])
    links=row.get("boomstarter_links",[])
    pitch=row.get("tracker_pitch")
    sponsors=row.get("archived_sponsors_candidates",[])
    if row.get("transport")!="response" or len(links)!=1 or len(clues)!=1 or not pitch or not any(s>0 for s in sponsors):
        continue
    ident=clues[0]
    if ident not in holds or (ident in success and row.get("outcome_evidence")!="successful"):
        continue
    entry=roster[ident]
    if route(links[0]["url"])!=route(entry["canonical_url"]) or normal(links[0]["title"])!=normal(entry["title"]):
        tracker_alias_pending.append(ident)
        continue
    if not any(normal(x.get("pitch",""))==normal(pitch) for x in entry["creator_frames"]):
        continue
    tracker_join[ident]=row

extra_sources=json.loads((root/"scope-games.json").read_text())
decisions=[]
reasons={}
for ident in sorted(scanned.keys()|tracker_join.keys()):
    entry=roster[ident]
    original=scanned.get(ident)
    if not alias_clear(ident):
        reasons[ident]=holds.get(ident) if ident not in blocked_aliases else "candidate_alias"
        continue
    if any(ALIAS.search(x["title"]+" "+x["pitch"]) for x in entry["creator_frames"]):
        reasons[ident]="creator_relaunch_wording"
        continue
    strong=None
    evidence_source=None
    if original:
        combined=" ".join([original["title"],original["pitch"],original["story"]])
        if ALIAS.search(combined) or (ident not in rules_reviewed and (ROLE.search(combined) or MIX.search(combined))):
            reasons[ident]="scope_or_relaunch_cue_in_original"
            continue
        if ident in manual or ident in rules_reviewed:
            label,anchor=(rules_reviewed if ident in rules_reviewed else manual)[ident]
            if normal(anchor) not in normal(combined):
                raise ValueError(f"Original does not show manual witness for {ident}")
            strong=(label,anchor,anchor)
        else:
            strong=story_evidence(original) or declared_deliverable(original) or funded_activity(original) or exact_original_evidence(original) or specific_funded_output(original)
        if strong:
            evidence_source=original
    if not strong and ident in tracker_join:
        mirror=tracker_join[ident]
        title=entry["title"]
        pitch=mirror["tracker_pitch"]
        combined=title+" "+pitch
        if not (ROLE.search(combined) or MIX.search(combined) or ALIAS.search(combined)):
            pair=mirror_reviewed.get(ident) or paired(title,pitch)
            if pair and (ident not in mirror_reviewed or normal(pair[1]) in normal(combined)):
                strong=(*pair,pitch)
                evidence_source=mirror
    if not strong:
        reasons[ident]="scope_evidence_still_insufficient"
        continue
    label,anchor,excerpt=strong
    decision={"platform":"Boomstarter","native_id":ident,"verdict":"excluded","title":entry["title"],
          "canonical_url":entry["canonical_url"],"disposition":label,"scope_evidence":anchor,
          "authored_scope_excerpt":excerpt[:400],"source_type":"boomstarter_original" if evidence_source is original else "startmen_mirror_exact_creator_pitch",
          "source":origin_receipt(evidence_source),"prior_native_source":entry["population_url"],
          "prior_launch_witness":entry["population_launch_proof"],"prior_outcome":entry["population_outcome"]}
    if str(ident) in extra_sources:
        decision["additional_rules_evidence"]=extra_sources[str(ident)]
    decisions.append(decision)
seen={x["native_id"] for x in decisions}
assert len(seen)==len(decisions) and not seen & prior and seen <= holds.keys()
def write(name,obj):
    (root/name).write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n")

if a.preview:
    for row in decisions:
        print(row["native_id"],row["source_type"],row["disposition"],row["title"],row["scope_evidence"],sep="\t")
    print("Approved rows:",len(decisions),"ready originals:",len(scanned),"joined tracker:",len(tracker_join))
else:
    for file in root.glob("decisions-*.ndjson"):
        file.unlink()
    for pos in range(0,len(decisions),48):
        (root/f"decisions-{pos:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in decisions[pos:pos+48]))
    write("credited-ids.json",sorted(seen))
    write("next-native-ids.json",sorted(holds.keys()-seen))
    write("merge-audit.json",{"reviewed":len(seen),"eligible":len(holds),"remaining":len(holds)-len(seen),
        "direct_warc_rows":len(direct)-326,"prior_original_warc_rows":326,"direct_exact_original_rows":len(scanned),"tracker_warc_rows":len(tracker)-780,"prior_tracker_warc_rows":780,
        "tracker_exact_author_pitch_rows":len(tracker_join),"tracker_ambiguous_route_or_title":len(set(tracker_alias_pending)),
        "original_transport":dict(Counter(r["transport"] for r in direct)),
        "tracker_transport":dict(Counter(r["transport"] for r in tracker)),
        "overlap_with_prior_7967":0,"before_boomstarter":len(prior),"after_boomstarter":len(prior|seen),
        "by_rule":dict(Counter(x["disposition"] for x in decisions)),"by_source":dict(Counter(x["source_type"] for x in decisions)),
        "scope_credit_by_cohort":dict(Counter(roster[x].get("cohort","previous_open_frontier") for x in seen)),
        "previous_frontier_remaining":sum(i not in seen and "cohort" not in row for i,row in roster.items()),
        "recovered_below_goal_remaining":sum(i not in seen and row.get("cohort")=="confirmed_below_goal_launch_without_previous_scope_credit" for i,row in roster.items()),
        "recovered_successes_remaining":sum(i not in seen for i in success),
        "explicit_open_reasons":reasons})
