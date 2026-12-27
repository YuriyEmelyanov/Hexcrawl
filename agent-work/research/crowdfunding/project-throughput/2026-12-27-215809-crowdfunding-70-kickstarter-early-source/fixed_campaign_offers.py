"""Recognize original fixed-format campaign offers using fundable scope and a named operation."""
from collections import Counter
import json
from pathlib import Path
import re
import sys
from specific_formats import STRONG_RISK, DIGITAL_RISK, normalize

def rx(part):
    return re.compile(r"\b(?:"+part+r")\b",re.I)

CROSS_SCOPE = rx(
    r"hexcrawl|role[ -]?playing|role.playing (?:games?|systems?)|ttrpg|rpg|d&d|dnd|"
    r"game ?masters?|campaign (?:mode|expansion|system)|adventure (?:rules|included)|"
    r"worldbuilding|world building|open world|exploration|pilot for|also (?:includes|comes with)|"
    r"stretch goals?|deliverables include|plus (?:a|an|the) (?:book|rules|campaign)"
)
RULES = {
    "fixed_tabletop_competition": (
        rx(r"(?:board|card|dice|trading card|part[yie]+|strategy|abstract strategy|board and card) games?"),
        rx(r"worker placement|pattern matching|tile matching|trick taking|trick-taking|deck building|"
           r"deck.building|memory game|press your luck|trivia|guess(?:ing)? (?:the|who|which)|"
           r"bid for|bidding|outbid|gain the most points|earn the most points|"
           r"defeat your opponents|beat your opponents|capture your opponents|"
           r"compete to (?:collect|assemble|score|earn|match|build|resurrect)|"
           r"co.operativ\w* (?:train|card|puzzle|party)|tower defense|"
           r"place your workers|place your tiles|make (?:word|colour|color) combinations|"
           r"running the most successful|hidden roles?"),
    ),
    "fixed_miniature_display_or_encounter": (
        rx(r"\d{2}\s*mm (?:scale |resin |fantasy )?(?:miniatures|wargame[s]?|figures)|"
           r"miniatur\w* for (?:your )?(?:tabletop|wargames?)|"
           r"\b(?:wargame|miniature) terrain (?:system|kits?|pieces?)"),
        rx(r"pre.?painted|pre.?punched|die.cut|laser.cut|folds? flat|resin.casted|resin.cast|"
           r"showcase|miniature figure casting|sculpted in|printed cardstock|"
           r"terrain.+(?:battlefield|deployment zone)|water.?slide decals"),
    ),
    "fixed_illustrated_reading_work": (
        rx(r"picture books?|children.s books?|board books?|graphic novels?|comic books?|"
           r"illustrated (?:novels?|memoirs?|collections?|biographies)|photography books?|"
           r"poetry (?:books?|collection)|cookbook|drawing manual"),
        rx(r"learn to cook|recipes? (?:from|for)|picture[s]? (?:of|from)|"
           r"illustrated (?:by|biography)|story (?:of|about|that follows)|"
           r"series chronicles|reads? (?:like|a true)|(?:pages?|cover) (?:of|in)|"
           r"publish (?:her|his|my|our)|collection of (?:illustrations|poems|photos|photographs)"),
    ),
    "fixed_real_world_consumer_goods": (
        rx(r"fountain pens?|wristwatches?|desk lamps?|water bottles?|"
           r"pens and notebooks|manual coffee grinders?|bike lights?|"
           r"bike locks?|guitar pedals?|hiking backpack[s]?|"
           r"ceramic bowls?|coffee mugs?|wrist ?bands?|kitchen knives|"
           r"cycle helmets?|camera lens|charging docks?|speaker stands?|"
           r"portable projectors?|usb microphones?"),
        rx(r"swiss (?:movement|made)|titanium|steel|carbon fiber|weather.proof|"
           r"USB.C|waterproof|compression (?:fit|fabric)|fits in your|mounts to|"
           r"charges your|cordless|vacuum.insulated|leak.proof|carrying capacity|"
           r"designed for cyclists|travel size|non.slip|sensor|"
           r"mechanical (?:movement|action)|stainless|machine.washable"),
    ),
}
TACTICAL_STRONG = rx(r"planetary|regional|overland|wilderness|ttrpg (?:system|rules)|"
   r"hex|hexagons?|hex tiles?|hexmap|terrain generator|map generator|worldbuilding|"
   r"includes? (?:game|adventure|rules)|adventure module")

def classify(row):
    title,pitch=normalize(row["title"]),normalize(row["pitch"])
    original=" ".join([title,pitch,*row.get("alternate_offer_texts",[])])
    for key,(item,detail) in RULES.items():
        match = item.search(title) or item.search(pitch)
        use = detail.search(pitch) or detail.search(title)
        if not (match and use):
            continue
        if key=="fixed_miniature_display_or_encounter":
            if TACTICAL_STRONG.search(original) or not re.search(r"terrain|miniatur|figurin",pitch,re.I):
                return None
        elif STRONG_RISK.search(original) or CROSS_SCOPE.search(original) or DIGITAL_RISK.search(original):
            return None
        return {**row,"status":"excluded_explicit_non_target_offer","rule":"archived_"+key,
                "named_offer":match.group(),"production_or_play_detail":use.group()}
    return None

if __name__=="__main__":
    data=Path(sys.argv[1])
    output=data.parent/"fixed-campaign-offers.ndjson"
    counts=Counter()
    with output.open("w") as out:
        for record in map(json.loads,data.open()):
            result=classify(record)
            if result:
                counts[result["rule"]]+=1
                print(json.dumps(result,ensure_ascii=False),file=out)
    (data.parent/"fixed-campaign-audit.json").write_text(json.dumps(counts,indent=2)+"\n")
    print(dict(counts))
