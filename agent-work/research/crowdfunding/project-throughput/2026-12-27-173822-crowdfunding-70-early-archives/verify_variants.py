"""Find new artifact decisions from archived creator text, preserving conflicting evidence."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import random
import re

import concrete_deliverables
from funded_activities import LEXICAL_HOLD, facts
from functional_offer import classify as functional_classify

ACTIVE = re.compile(
    r"\b(?:hex(?:[ -]?(?:crawl\w*|maps?|grids?|tiles?|agonal))|"
    r"hexcrawl\w*|point.?crawl|wilderness (?:map|travel|crawl|exploration)|"
    r"overland (?:exploration|travel|map)|regional maps?|"
    r"cartograph\w+|maps? of the world|game master|dungeon master|"
    r"campaign setting|player characters|old.school essentials|"
    r"adventure module|rpg|ttrpg|d&d|dnd|r[oô]liste\w*|"
    r"rollenspiel|creat(e|ing) your own (?:world|terrain|places|map))\b",re.I)
CONTEXT_HOLD = re.compile(
    r"\b(?:based on the game|campaigns? for (?:the game|players)|"
    r"playable (?:world|adventure|map)|role.play|livre dont vous [êe]tes|"
    r"gamebook|board[ -]?games?|card[ -]?games?|pathfinder|5e|d20|"
    r"table.?top|the rules|rulebook|dice|miniatures?|"
    r"video game adapted|cross.media|tie.in game|audio game|"
    r"relaunch\w*|reboot\w*|reprint of our first campaign)\b",re.I)
SENSITIVE_CATEGORY = re.compile(r"tabletop|playing cards|board games|live games|gaming hardware", re.I)

def load_screen(path):
    return {r["native_id"]:r for r in map(json.loads,path.open())}

def verify(args):
    legacy=load_screen(args.legacy)
    checked=Counter()
    groups=defaultdict(list)
    candidates=[]
    with (args.out/"kickstarter-variant-decisions.ndjson").open("w") as w, (
        args.out/"creator-pitch-variant-holds.ndjson"
    ).open("w") as hold:
        for row in map(json.loads,args.input.open()):
            checked["considered"]+=1
            corpus=" ".join([row["title"],row["pitch"],row.get("profile_blurb") or "",*row.get("alternate_offer_texts",[])])
            scope=ACTIVE.search(corpus) or LEXICAL_HOLD.search(corpus) or CONTEXT_HOLD.search(corpus)
            if scope or SENSITIVE_CATEGORY.search(row["category"]+" "+row["subcategory"]):
                marker=scope.group() if scope else "creator chose a tabletop category"
                pending=dict(row,reason="potential_target_or_mixed_scope",hold_signal=marker)
                print(json.dumps(pending,ensure_ascii=False),file=hold)
                candidates.append({k:pending[k] for k in ("native_id","canonical_url","title","launch_utc","pitch",
                                                           "alternate_offer_texts","hold_signal","category","source_line")})
                checked["candidate_or_format_hold"]+=1
                continue
            original=legacy.get(row["native_id"])
            concrete=concrete_deliverables.classify(row)
            if concrete and concrete.get("hold_signal"):
                concrete=None
            feature=functional_classify(row)
            if feature and feature.get("hold_signal"):
                feature=None
            context=facts(row,row["source_capture"])
            if context and context.get("hold_signal"):
                context=None
            result=concrete or feature or context or original
            if result is None:
                checked["insufficient_affirmative_offer"]+=1
                print(json.dumps(dict(row,reason="insufficient_affirmative_offer"),ensure_ascii=False),file=hold)
                continue
            # Return the original source locator even if the classifier emits abbreviated rows.
            result=dict(row,**{k:v for k,v in result.items() if k not in row})
            checked["decisions_before_manual_check"]+=1
            groups[result["rule"]].append(result)
            print(json.dumps(result,ensure_ascii=False),file=w)
    rng=random.Random(222015)
    audit={"counts":checked,"groups":{k:{"count":len(v),"sample":rng.sample(v,min(22,len(v)))} for k,v in groups.items()}}
    (args.out/"variant-candidate-scope.json").write_text(json.dumps(candidates,ensure_ascii=False,indent=2)+"\n")
    (args.out/"variant-decision-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(checked))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("legacy",type=Path)
    parser.add_argument("out",type=Path)
    verify(parser.parse_args())
if __name__=="__main__":
    main()
