"""Reconcile unresolved Kickstarter archive rows and emit only evidenced verdicts."""
import collections
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).parent
KEYS = json.loads((ROOT / "r5-priority-keys.json").read_text())

def archive_rows():
    by_key = {}
    for family, paths in (("early", sorted(ROOT.glob("r3-warc-*.jsonl"), reverse=True)),
                          ("followup", [ROOT / "r4-new-warc.jsonl"])):
        for path in paths:
            with path.open() as stream:
                for line in stream:
                    row = json.loads(line)
                    if row.get("title") and row.get("launch_utc"):
                        by_key.setdefault((family,row["index"],int(row["native_id"])),row)
    return [dict(by_key[(family,index,native)],priority_position=i) for i,(family,index,native,*_) in enumerate(KEYS)]

GUARD = re.compile(r"\b(?:hex\w*|region(?:al)? map|overland|wilderness|gazetteer|"
                   r"role[ -]?play(?:ing)? (?:rules|game|supplement)|ttrpg|"
                   r"tabletop rpg|campaign setting|map making|map generation|"
                   r"tabletop adaptation|tabletop companion|battle ?maps?|world map)\b",re.I)

RULES = [
    ("digital_distribution_and_executable_format",
     r"video[ -]?game|first[ -]person shooter|top[ -]down (?:shooter|platformer)|"
     r"side[ -]scrolling (?:action|platformer)|3d platformer|pc game|mobile game|"
     r"playstation game|game for (?:pc|android|ios|windows)|visual novel|action rpg",
     r"steam|unreal engine|unity3d|unity engine|google play|app store|"
     r"windows and mac|keyboard controls|sprites?|gamepad|console versions?|"
     r"controller support|digital download|steam keys?", 
     "The author identifies distinct digital media and delivery or implementation terms for its executable game."),
    ("card_or_board_game_fixed_mechanics",
     r"card game|board game|dice game|deck-building game|miniatures skirmish game|"
     r"competitive party game|collectible card game",
     r"victory points?|discard pile|score the most|highest (?:score|points?)|"
     r"shuffle the deck|hand of cards|worker placement|trick taking|draw [2345] cards|"
     r"discard two cards|deck building|choose a card|play a card|first player to|"
     r"the winner|wins the game|until someone wins|moves their pieces?",
     "The original offer explicitly identifies a fixed game format and its component-based victory, turn or scoring rules."),
    ("specific_static_non_game_deliverable",
     r"graphic novel|comic book|documentary film|book of poems|live performance|"
     r"enamel pins?|polyhedral dice|vinyl record|dungeon master screens?|"
     r"leather dice (?:bag|pouch)|roleplaying dice",
     r"print run|printing costs|colour pages|inked pages|on vinyl|post-production|"
     r"cinematography|cast and crew|page count|28mm|screen print|hard enamel|soft enamel|"
     r"resin cast|hand stitched|embroidery|steel dice|dice pouch|full-colour printing",
     "The identified physical or static media product is corroborated by the author's fabrication or production details."),
]
RULES = [(i,re.compile(r"\b(?:"+a+r")\b",re.I),re.compile(r"\b(?:"+b+r")\b",re.I),reason)
         for i,a,b,reason in RULES]

def decide(row):
    title = row["title"]
    blurb = row.get("blurb","")
    body = row.get("story","")
    rewards = " ".join(row.get("rewards",[]))
    headline = title+" "+blurb
    full = headline+" "+body+" "+rewards
    if len(full)<150 or GUARD.search(full):
        return None
    for rule, offer, corroboration, why in RULES:
        main = offer.search(headline)
        supporting = corroboration.search(body+" "+rewards)
        if main and supporting and main.group().casefold()!=supporting.group().casefold():
            return {"status":"excluded","rule_id":rule,"basis":why,"evidence_terms":[main.group(),supporting.group()]}
    return None

def reduce(row):
    fields = ("platform","native_id","priority_position","index","launch_year","launch_utc","title",
              "source_locator","source_url","canonical_url","outcome_as_reported","source_category","blurb")
    return {f:row.get(f) for f in fields}

def main():
    rows=archive_rows()
    task,*args=sys.argv[1:]
    lo,hi=map(int,args[:2])
    if task=="titles":
        for row in rows[lo:hi]:
            print(row["priority_position"],row["title"][:85],"|",row.get("blurb","")[:115])
    elif task=="originals":
        for i in [int(x) for x in args]:
            row=rows[i]
            print(i,row["title"],row.get("blurb",""),row.get("story","")[:850],row.get("rewards",[])[:2])
    elif task=="review":
        print(json.dumps([{**reduce(row),"offer_rule":decide(row)} for row in rows[lo:hi]],ensure_ascii=False))

if __name__=="__main__":
    main()
