"""Recognize original creator outputs with verifiable constraints, audience, or fabrication."""
import json
from pathlib import Path
import sys

import direct_offer_clauses as scan
from bounded_outputs import RPG
from scope_products import clean, words

RISK = words(r"game[ -]?play|game mechanics|fantasy worlds?|"
             r"choose.your.own|level generation|game setting|map making|"
             r"maps?|campaign setting|adventurers|game designer|gaming|"
             r"solo play|scenario book|edition for|game worlds|"
             r"upcoming game|role of a|worldbuilding|kickstarter again|third attempt|"
             r"rerelease|re[ -]launch|past campaign|last campaign|retry")
PRODUCES = words(r"make|creating|launch\w*|build\w*|start\w*|"
                 r"develop\w*|design\w*|invent\w*|finish\w*|release\w*|"
                 r"produc\w*|our first|raising funds|help us|would like to|"
                 r"fund\w*|support|offer\w*|introduc\w*|created|"
                 r"install\w*|our new|my new|bringing|bring to|"
                 r"handcraft\w*|craft\w*|custom\w*|print\w*|publish\w*")
SPECS = [
    (
        "music_explicit_recording_and_issue",
        r"an? album|new album|first album|second album|debut album|studio album|"
        r"our album|recording album|double album|vinyl pressing|vinyl lp|"
        r"vinyl record[s]?|vinyl album|studio sessions|final mixes",
        r"sign\w*|record\w*|tracks?|songs?|music\w*|disc[s]?|cassettes?|"
        r"vinyl|masters?|mix\w*|remaster\w*|analog|press\w*|"
        r"compos\w*|instrument\w*|digital download|[0-9]+ original|recorded",
        r"music|design|art|film|perform|publishing",
    ),
    (
        "running_a_named_food_business",
        r"food truck|mobile bakery|coffee cart|ice cream (?:shop|truck)|"
        r"mobile kitchen|small batch bakery|microbrewery|coffee roaster|"
        r"drive.through coffee|mobile coffee|neighbou?rhood caf[eé]",
        r"bak\w*|serv\w*|slow roast\w*|coffee|brew\w*|baked goods|"
        r"local ingredients|vegan|refurbish\w*|rent\w*|"
        r"espresso|restaurant|make fresh|kitchen|bring .{0,30} to",
        r"food|crafts|technology|design|photography|film|community|art",
    ),
    (
        "specific_food_or_drink_batch",
        r"sourdough bread|hot sauces?|chili sauces?|chocolate bars?|"
        r"cold brew coffee|specialty coffee beans?|granola bars?|"
        r"craft beer|sparkling beverages?|protein powders?|bottled juice|"
        r"fermented sauces?|bakery boxes?",
        r"ferment\w*|roast\w*|beans?|butter|chocolate|mix\w*|brewing|"
        r"bottl\w*|small batches|hand.selected|ingredient[s]?|harvest\w*|"
        r"spic\w*|flavou?rs?|baked|gluten.free|vegan|organic|sugar",
        r"food|crafts|art|design|technology",
    ),
    (
        "functional_cooking_or_growing_equipment",
        r"frying pans?|cooking pans?|pizza ovens?|griddles?|coffee brewers?|"
        r"espresso machines?|chef knives|kitchen knives|mandoline slicers?|"
        r"garden beds?|raised bed gardens?|garden hoses?|compost bins?|"
        r"seed starters?|indoor gardens?|hydroponic systems?",
        r"stainless|alumin\w*|grows?|safety|slice\w*|seedlings?|"
        r"soil|water\w*|produces?|built from|blades?|sear\w*|temperatur\w*|"
        r"plant\w*|self.watering|cooking|serving|heat\w*|steel|"
        r"ceramic|grill\w*|cook\w*|baking|airtight|copper",
        r"food|crafts|design|technology|photography|art",
    ),
    (
        "protective_clothing_or_footwear",
        r"running shoes?|working boots?|hiking boots?|"
        r"winter coats?|leather jackets?|waterproof jackets?|"
        r"motorcycle jackets?|running shorts?|compression socks?|"
        r"swimsuits?|bathing suits?|rain jackets?|cycling jerseys?|"
        r"workout leggings?|hemp socks?|work gloves?",
        r"cotton|breathable|nylon|seam\w*|wool|waterproof|"
        r"bamboo|recycled|fabric|linen|lightweight|"
        r"hand stitch\w*|hand made|durab\w*|fit\w*|"
        r"weather|wear\w*|ventilat\w*|leather|moisture.wicking|stretch",
        r"fashion|crafts|design|art|technology",
    ),
    (
        "space_and_furniture_for_measurable_use",
        r"folding desks?|standing desks?|office chairs?|coffee tables?|"
        r"folding chairs?|wall shelv\w*|shelving unit[s]?|"
        r"bike racks?|bicycle racks?|luggage racks?|book shelves?|bookcases?",
        r"load|weight|holds?|wood\w*|mount\w*|modular|"
        r"attachments?|materials?|hand\w*|safety|fold\w*|scratch.resistant|"
        r"millimeters?|(?:\d+\s*(?:inches|cm|mm|lbs|kg))|wall|storage|steel|"
        r"alumin\w*|ergonomic|easily assemb\w*|portable|foldable",
        r"technology|design|crafts|fashion|art|food",
    ),
    (
        "graphics_production_explicit_quantity",
        r"print edition|graphic novel|collected (?:strip[s]?|issues)|"
        r"comic book|one.shot comic|manga collection|art book|"
        r"photography book|illustrated anthology|illustrated hardcover",
        r"(?:\d{2,4}\s*[ -]?pages?)|"
        r"parts? [1-9]|issues? (?:[1-9]|number)|"
        r"(?:contains|collected|includes) (?:[1-9]|previous)|"
        r"hardcover|paperback|signed copies|"
        r"publication|back cover|cover illustrator|"
        r"first time in print|laser print\w*|full.colou?r panels?",
        r"publishing|comics|art|film|photography|design",
    ),
    (
        "measurable_dress_and_accessories",
        r"leather wallets?|backpacks?|laptop bags?|"
        r"duffel bags?|handbags?|messenger bags?|daypacks?|"
        r"hiking packs?|travel bags?|carry.?ons?|camera bags?|"
        r"travel organizers?|eyeglass cases?|lens cases?",
        r"(?:\d+\s*(?:inches|mm|cm|liters|oz|g))|"
        r"vegan|pockets?|straps?|built.in|closures?|water.repellent|"
        r"zipper[s]?|compartment[s]?|cotton|fabric|"
        r"stitch\w*|leather|durab\w*|canvas|nylon|twill|washable",
        r"fashion|crafts|art|design|technology|photography",
    ),
    (
        "small_holder_with_physical_feature",
        r"charging stations?|power strips?|desk organizers?|"
        r"charging docks?|phone cradles?|phone docks?|phonestand[s]?|"
        r"smartphone stands?|laptop stands?|monitor stands?|"
        r"cable organizers?|key organizers?|watch stands?|coat hooks?",
        r"pins?|holds?|hand\w*|storage|mount\w*|charg\w*|stainless|"
        r"cables?|metal|desk|wood\w*|alumin\w*|aluminium|"
        r"slots?|compact|portable|cords?|"
        r"copper|\d+\s*(?:watts|mm|degrees?)|rotation|"
        r"bamboo|shelf|steel|acrylic|plastic|magnets?",
        r"technology|design|art|crafts|fashion|photography",
    ),
    (
        "bounded_exhibition_collection",
        r"photography exhibition|museum exhibition|gallery exhibition|"
        r"local art festival|photo festival|film festival|dance festival|"
        r"arts festival|group exhibition|gallery show|public art exhibit",
        r"galler\w*|sculpt\w*|artwork|film|photograph\w*|venue|"
        r"artis\w*|locally|curat\w*|community|"
        r"opening|showcas\w*|exhibit\w*|sites?|"
        r"events?|visitors?|sessions?|install\w*|print\w*",
        r"art|crafts|photography|film|design|theater|dance|journalism",
    ),
]
PATTERNS = [(group, words(offer), words(detail), words(cats)) for group, offer, detail, cats in SPECS]


def identify(row):
    title, pitch, category = (clean(row.get(key)) for key in ("title", "pitch", "category"))
    text = " ".join((title, pitch, clean(row.get("profile_blurb")),
                     json.dumps(row.get("alternate_offer_texts") or [], ensure_ascii=False)))
    if RPG.search(text) or RISK.search(text):
        return False
    if len(pitch.split()) < 8:
        return None
    accepted = []
    for group, thing, evidence, cats in PATTERNS:
        if not cats.search(category):
            continue
        labeled, stated = thing.search(title), thing.search(pitch)
        if not labeled and not stated:
            continue
        if not labeled and (stated.start() > 70 or not PRODUCES.search(pitch)):
            continue
        if not stated and not PRODUCES.search(pitch) and not re_has_number(pitch):
            continue
        obj = labeled or stated
        independent = next((match for match in evidence.finditer(pitch) if match.group() not in obj.group() and
                            (not stated or match.end() <= stated.start() or match.start() >= stated.end())), None)
        if independent:
            accepted.append((group, "named campaign format and separate concrete detail", obj.group(),independent.group()))
    return accepted[0] if len(accepted) == 1 else None


QUANTITY = words(r"\d+(?:[.,]\d+)?\s*(?:inches|mm|cm|kg|lbs|pages?|watts|oz|years?|tracks?|songs?)")


def re_has_number(text):
    return QUANTITY.search(text)


if __name__ == "__main__":
    scan.identify = identify
    scan.main(*map(Path,sys.argv[1:]))
