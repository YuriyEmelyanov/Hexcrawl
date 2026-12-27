"""Resolve specific published accessories and character options from exact original links."""
import json,re,sys
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter
from adjudicate_author_links import title_match

D=Path(sys.argv[1])
patterns={
    "specific_3d_local_building_model":(
        r"\bSTL(?: files?)?\b",
        r"\b(?:dwarven tower|dwarven mine|dwarven ruins|dwarven constructs|"
        r"crystal fortress|multi.level ruins|battlefields?|pre.supported miniatures|"
        r"3d printable miniatures|printed miniature[s]?|sci.fi modular terrain)\b"),
    "specific_character_creation_and_subclasses":(
        r"\b(?:subclasses|character.building|character creation|hero points?)\b",
        r"\b(?:subclasses|complex characters|heroic action[s]?|character traits|"
        r"crafting complex characters|5e subclasses|create a hero)\b"),
    "specific_fixed_reference_work":(
        r"\b(?:art book|stock art|illustrations?|ancient stoic tome|"
        r"english translation|baseball|hockey)\b",
        r"\b(?:pin.up art|licensed for personal|licensed for commercial|"
        r"art.{0,30}depicting|illustrations? by|stoic tome|"
        r"reference book|simulat\w* baseball|table ?top hockey)\b"),
    "specific_named_equipment_or_companions":(
        r"\b(?:magic items|companions?|familiars?|pets|mounts|"
        r"arcane bag|alchem\w*)\b",
        r"\b(?:dozens of magic items|pets, familiars|unique pets|"
        r"bag full of magical ferrets|alchemy and brewing|"
        r"alchemy & brewing|potion.making|complex companions)\b"),
}
RISK=re.compile(r"\b(?:hexcrawl\w*|hexmap\w*|hex\w* maps?|regional maps?|"
                r"overland|wilderness|generat\w*|adventure module|"
                r"adventures? includ|short campaigns?|worldbuilding|"
                r"plus (?:an |a )?(?:adventure|campaign|game|module)|"
                r"sandbox|relaunch\w*|new edition|previous campaign)\b",re.I)

def evaluate(r):
    if r["linked_class"]!="publisher_catalog_work" or r.get("additional_links"):
        return
    title=r.get("title") or ""
    pitch=r.get("pitch") or ""
    exact=title_match(title,urlsplit(r["publisher_link"]).path.rstrip("/").split("/")[-1])
    if not exact:
        return
    if RISK.search(" ".join([title,pitch,r.get("profile_blurb") or "",*r.get("additional_original_scope",[])])):
        return
    matched=[]
    for rule,(medium,details) in patterns.items():
        a=re.search(medium,title+" "+pitch,re.I)
        b=re.search(details,pitch,re.I)
        if a and b:
            matched.append((rule,a.group(),b.group()))
    if len(matched)==1:
        rule,medium,detail=matched[0]
        return dict(r,rule="publisher_catalog_"+rule,exact_offer=medium,explicit_detail=detail,
                    matched_title=exact,status="excluded_explicit_non_target_offer")

f=D/"kickstarter-original-author-link-holds.ndjson"
counts=Counter()
with (D/"publisher-type-positive.ndjson").open("w") as out:
    for row in map(json.loads,f.open()):
        if positive:=evaluate(row):
            print(json.dumps(positive,ensure_ascii=False),file=out)
            counts[positive["rule"]]+=1
(D/"publisher-type-audit.json").write_text(json.dumps(dict(counts),indent=2)+"\n")
