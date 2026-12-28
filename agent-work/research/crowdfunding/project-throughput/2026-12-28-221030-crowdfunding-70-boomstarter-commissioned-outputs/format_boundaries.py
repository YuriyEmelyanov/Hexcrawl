"""Credit explicitly bounded digital games, accessories and local encounter maps."""
from collections import defaultdict
import json
from pathlib import Path
import random
import re
import sys

from concrete_deliverables import clean, terms

TABLETOP = terms(
    r"table.?top|ttrpg\w*|dnd|d&d|jdr|rollenspiel|jeu de r[oô]le|"
    r"board games?|card games?|physical board|book of adventures|"
    r"rulebooks?|character sheets?|dice mechanics|"
    r"adventure module|campaign toolkit|creator tool|map making app|"
    r"roll20|foundry vtt|virtual tabletop|campaign sourcebooks?|"
    r"printable maps?|map (?:maker|generator)|"
    r"adaptation of the tabletop|relaunch|reboot|"
    r"support the digital and physical editions|"
    r"campaign setting|supplement for the tabletop game"
)
DIGITAL = terms(
    r"steam (?:early access|key|release|page|greenlight)|steam and (?:mac|pc|linux)|"
    r"for (?:pc and mac|pc or mac|pc and consoles|android and ios|"
    r"iphone and ipad|windows and linux|ios and android|"
    r"playstation \d|xbox (?:one|series)|nintendo switch)|"
    r"on (?:steam|nintendo switch|ios|xbox|the app store|playstation \d)|"
    r"(?:windows|pc) (?:video|computer) game|"
    r"iphone (?:app|game)|android (?:app|game)|"
    r"console (?:release|video game)|"
    r"mmorpg|mmoarpg|browser.based (?:strategy|rpg|game)|"
    r"playable (?:in|on) your browser|"
    r"(?:developed|made|created|built) (?:in|with|using) (?:unity|unreal engine|godot|rpg maker)"
)
ACTION = terms(
    r"(?:2d|3d) (?:platformer|shooter|puzzle|rpg|game)|(?:online|massively|competitive|co.op) multiplayer|"
    r"pixel art|first.person (?:shooter|puzzle|action|adventure)|"
    r"side.scrolling|platformer|fps|level[s]?|controller|mobile game|"
    r"real.time (?:strategy|combat)|gamer[s]?|gaming|videogame|"
    r"open.world|puzzle.game|point.and.click|single.player|"
    r"jrpg|turn.based (?:combat|strategy|shooting)|action.rpg|"
    r"survival (?:game|horror)|"
    r"early access|demo|alpha build|beta build|"
    r"procedurally generat\w*|"
    r"shoot\w*|craft\w*|racing|simulation|"
    r"power.ups?|top.down|isometric|"
    r"play as|fight against|jump|buy equipment|"
    r"online with friends|server|"
    r"build and explore|in.game combat"
)
REGIONAL = terms(
    r"hex\w*|regional maps?|overland|world maps?|city maps?|settlement maps?|"
    r"cartograph\w*|world[ -]?build\w*|hexcrawl\w*|"
    r"point.crawl\w*|region creation|path and node maps|"
    r"campaign settings?|wilderness travel|create your own world|"
    r"map generation|build maps?|make maps?|tile generation|regional toolkit|"
    r"relaunch\w*|reboot\w*|new game rules|new rules and|"
    r"scenario book|map maker|overworld|planets?|civilizati\w*|dragon.touched lands|wilderness|"
    r"maps at different scales|landscape tile|atlas|build a city|"
    r"customizable maps|map editor|"
    r"procedurally generat\w* terrain|"
    r"mixed bundle|stretch.goal (?:campaign|book|map)|"
    r"worldbuilding and adventure design|"
    r"rules expansion|wilderness generator|maps? of the country"
)
LOCAL = terms(
    r"battle ?maps?|battle ?mats?|encounter maps?|"
    r"encounter mats?|combat maps?|combat mats?|"
    r"floor plans? for (?:combat|tabletop)|"
    r"maps? for tactical encounters"
)
LOCAL_DETAIL = terms(
    r"1[ -]inch squares?|one.inch (?:grid|squares)|"
    r"one.inch scale|\d+\s*(?:by|x|×)\s*\d+[ -](?:foot|ft)[ -]squares?|"
    r"grid(?:ded)? (?:and|or|&) gridless|"
    r"gridless (?:and|or|&) grid(?:ded)?|"
    r"room maps?|cellars?|castle rooms?|individual interiors?|"
    r"tactical (?:combat|encounters?)|"
    r"buildings? interiors?|dungeon floors?|floorplans?|"
    r"battle ?map packs?|"
    r"(?:vtt|foundry|roll20) battle ?maps?|"
    r"combat encounters? with|"
    r"map(s)? of (?:an?|the) (?:room|house|cellar|battlefield|throne room)|"
    r"\b(?:25|28|32)\s*mm scale|"
    r"detail(?:ed)? (?:streets and buildings|dungeon and interior scenes)"
)
DICE = terms(
    r"dice (?:towers?|trays?|bags?|vaults?|storage|boxes|cases?|holders?)|"
    r"(?:7|seven|polyhedral|seven.piece) (?:set of )?dice (?:sets?|collection)|"
    r"(?:hand.poured|resin|metal|gemstone|glass|wooden|silicone) "
    r"(?:dice sets?|polyhedral dice|sharp.edged dice)"
)
DICE_DETAIL = terms(
    r"(?:roll|store|carry|display|holds?) (?:the |your )?dice|"
    r"(?:protect|store) your dice|"
    r"engrave\w*|hand.made|wooden|resin|metal|"
    r"brass|copper|wood\w*|machined|hand.poured|"
    r"sizing|glitter|stone|glass|acrylic|laser.cut|"
    r"leather|felt lining|handcrafted|zinc|"
    r"polyhedral|rolling surface|"
    r"(?:solid|hollow) cores?|"
    r"magnet\w*|custom colou?rs?|"
    r"genuine gem\w*|\d+\s*mm|precision.cut"
)
MIXED_DICE = terms(
    r"miniatures?|dice games?|adventures? for|new adventures?|"
    r"map\w*|includes? rules|rulesets?|rulebooks?|"
    r"solo play|scenario deck|character sheets?|"
    r"encounter table|supplement|campaign book"
)


def classify(row):
    title, pitch = (clean(row.get(k)) for k in ("title", "pitch"))
    text = " ".join((title, pitch, clean(row.get("profile_blurb")),
                     *(clean(x) for x in row.get("alternate_offer_texts", []))))
    if not row.get("launch_utc") or not row.get("canonical_url") or len(pitch.split()) < 4:
        return None
    for rule, offer, fact, protected in (
        ("named digital platform and independent gameplay or development detail", DIGITAL, ACTION, TABLETOP),
        ("local combat or interior encounter map with scale or room evidence", LOCAL, LOCAL_DETAIL, REGIONAL),
        ("standalone dice or storage with material, construction, or handling detail", DICE, DICE_DETAIL, MIXED_DICE),
    ):
        if protected.search(text):
            continue
        match = offer.search(pitch)
        remainder = pitch
        if match:
            remainder = pitch[:match.start()] + " " + pitch[match.end():]
        else:
            match = offer.search(title)
        if match and (witness := fact.search(remainder)):
            return dict(row, status="excluded_explicit_non_target_offer", rule=rule,
                        offered_object=match.group(), source_fact=witness.group())
    return None


def main():
    source, output, audit = map(Path, sys.argv[1:4])
    groups = defaultdict(list)
    with source.open() as rows, output.open("w") as stream:
        for line in rows:
            if row := classify(json.loads(line)):
                print(json.dumps(row, ensure_ascii=False), file=stream)
                groups[row["rule"]].append([row[k] for k in
                    ("native_id", "title", "pitch", "offered_object", "source_fact")])
    rng = random.Random(273)
    audit.write_text(json.dumps({rule: {"count": len(rows),
                          "sample": rng.sample(rows, min(len(rows), 34))}
                          for rule, rows in groups.items()}, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
