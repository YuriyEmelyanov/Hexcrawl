"""Credit source-disclosed local tabletop components and real-use manufactured items."""
from collections import defaultdict
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

source,out,qa,*previous=map(Path,sys.argv[1:])
closed={row["native_id"] for p in previous for row in map(json.loads,p.open())}

def words(expression):
    return re.compile(r"\b(?:"+expression+r")\b",re.I)

context_risk=words(
    r"hex\w*|point.?crawl|path.?crawl|overland|wilderness|"
    r"cartograph\w*|regional|terrain generat\w*|regional terrain|"
    r"maps?|sandbox|world[ -]?build\w*|explor\w+ (?:the|a|an) (?:region|world|realm)|"
    r"campaign setting|campaign guides?|campaign books?|set in the world of|"
    r"adventures?|adventur\w+ kit|adventur\w+ map|"
    r"home.?brew|compatible stat blocks|monster statblocks?|"
    r"stat blocks?|character sheets?|character rules|"
    r"lorebooks?|bestiar\w*|new rules|core rules|rulebooks?|"
    r"game masters?|dm tools?|game masters? kit|"
    r"places of interest|location generators?|rule[ -]?book|zines?|"
    r"playable scenarios?|campaign expansion|includes? a module|"
    r"print.and.play|starter sets?|one.shots?|actual play|mystery to solve|"
    r"rewards include|full catalog|printed guides?|setting guide|"
    r"sample adventures?|mixed rewards?|bonus game|mega pack.*board games|catalog|catalogue|quest game|reference cards?|playing card decks?|board game expansion"
)
miniature=words(
    r"miniatures?|figurines?|armed figures?|model figures?|"
    r"scale models?|character busts?|sculpted busts?|"
    r"model busts?|tabletop figures?|action figures?|collectible models?|"
    r"collectable figures?|model cars?|model trains?|resin miniatures?|"
    r"character models?|vehicle models?|plastic models?|"
    r"collectible statues?|display statuettes?|printable models?"
)
medium=words(
    r"(?:stl|obj|fbx) files?|stls?|"
    r"3d print\w*|3d files?|resin|plastic kit|"
    r"pre.supported|printable|3d models?|"
    r"metal cast\w*|white metal|sculpt\w*|"
    r"hand.cast|kitbash\w*|hand paint\w*|"
    r"\d{2,3}\s*mm|1\s*[:/]\s*[1-9]\d{0,2}"
)
scale=words(r"(?:[1-9]\d{0,2})\s*mm|1\s*[:/]\s*(?:6|8|9|10|12|14|16|20|24|25|32|35|43|48|50|56|64|72|76|87|100|120|144|160)|scale figure")
component=words(
    r"dice towers?|dice trays?|dice bags?|dice maker|dice boxes?|"
    r"dice containers?|dice shelves?|dice caddies|dice cups?|dice sets?|set of dice|d20s?|dice molds?|"
    r"dice rolling tray|dice jail|dice vaults?|"
    r"acrylic condition markers?|dice dispensers?|"
    r"tactical token holders?|miniature bases?|"
    r"miniature transport cases?|miniature display cases?|"
    r"standee bases?|card sleeves?|card decks? storage|"
    r"card organizers?|card organisers?|poker case|"
    r"card sleeves|playing card cases?|"
    r"model display stands?|token organisers?|token organizers?|"
    r"measuring gauges?|measuring sticks?|wargaming rulers?|"
    r"arcade controllers?|arcade buttons?|video game controller|"
    r"foldable gaming table|board game table|game table topper"
)
production=words(
    r"(?:hand.made|handcrafted|custom|customized|design\w*|"
    r"portable|washable|waterproof|"
    r"large|small|engraved|mahogany|oak|petg|pla|"
    r"leather|wood|velvet|acrylic|resin|cotton|metal|plastic|"
    r"ceramic|3d print\w*|pre.supported|stls?|"
    r"foam|magnetic|stainless|machine wash\w*|laser.cut|"
    r"silicone|sized|foldable|folding|full.color|storage|stackable|"
    r"modular|usable|roll|rolling|rolls|keeps|holds|holding|connecting|"
    r"case|organis\w*|organiz\w*|clips?|fits|measure\w*|"
    r"protect\w*|tools? for|made of|crafted)"
)
fixed_scene=words(
    r"1 inch squares?|one.inch squares?|square tiles?|"
    r"one.inch grid|1.inch grid|28mm grid|"
    r"skirmish maps?|dungeon boards?|battle boards?|"
    r"modular dungeon tiles?|dungeon floors?|dungeon corridors?|"
    r"wargaming terrain|dungeon scenery|dungeon dressing|city street terrain|"
    r"school furniture|hospital furniture|dollhouse furniture|"
    r"miniature furniture|armory accessories|dungeon wall|wall sections?|"
    r"28mm (?:tabletop |modular |)terrain|32mm (?:tabletop |modular |)terrain"
)
scene_risk=words(
    r"dungeons? and wild\w*|building whole cities|world|"
    r"roll to generat\w*|range of scales|navigation|randomly generat\w*|"
    r"terrain rules|risk of exhaustion|the whole realm|campaign|portal into|"
    r"exploration|regions?|wilderness|interchangeable landing zones"
)
mini_risk=words(
    r"terrain|dioramas?|tiles?|scenery|buildings?|maps?|campaign (?:pack|bundle)|"
    r"game rules|skirmish rules|"
    r"party game|expansion rules|fantasy world|printable assets|"
    r"stock assets|illustration assets|character creator|dungeon dressing|dice craftsmanship|cases? systems?|trench system|miniature art canvas|reference cards?|miniature carry|portable container"
)
objects=words(
    r"headphones?|portable speakers?|earphones?|ski poles?|snowboards?|"
    r"insulated (?:cup|flask|mugs?)|travel mugs?|travel tumblers?|"
    r"glasses case|sunglasses|glasses frame|compact umbrella|"
    r"phone (?:grips?|dock|accessory|adapter|keyboard)|"
    r"phone.gimbal|iPhone mount|universal mounts?|"
    r"pillows?|sleeping bags?|mattresses?|"
    r"dog toys?|dog leashes?|pet beds?|dog bowl|feeding bowl|dog harness|"
    r"sweatshirts?|rucksacks?|duffel bags?|backpacks?|laptop backpacks?|"
    r"strapless bras?|shoe straps?|bike (?:rack|seat|tube)|cycling helmet|"
    r"handbags?|wallets?|suitcases?|messenger bags?|ultralight backpacks?|"
    r"electronic drum kit|piano keyboard|guitar (?:neck|pickup|tuner)|"
    r"toothpaste caps?|bicycle frames?|bike trailer|electric skateboard|"
    r"toiletry bag|portable showers?|dry bags?|writing instruments?|"
    r"protective sleeve|tablet keyboard|electronic locks?|door lock|"
    r"paint palettes?|lighting rig|usb adapter|wireless keyboard|"
    r"stainless steel thermos|bike saddles?|sunglasses case|coffee scale|"
    r"cutlery kit|camping utensils?|camp cookware|mini camping stove|"
    r"woodworking tools?|power drill|portable workbench|knitting kit"
)
object_components=words(
    r"steel|titanium|aluminium|aluminum|silicone|bamboo|cork|wood|ceramic|"
    r"cotton|leather|rubber|nylon|acrylic|mechanical|sensor|"
    r"wireless|adjustable|waterproof|lightweight|portable|"
    r"foldable|folding|battery|solar|rechargeable|usb|"
    r"working parts|insulated|washable|digital control|"
    r"recycled|recharge\w*|built.in|ventilat\w*|weatherproof|"
    r"machine made|fitted|temperature|attached|hardware|"
    r"hrs?|lumens?|watt\w*|slides?|printed|threaded|pocket|storage|cushion"
)
generic_game=words(r"games?|gaming|rpg\w*|ttrpg\w*|table.?top|simulation|fictional story")
artifact_use=words(r"clothing|wash\w*|attach\w+|charge\w*|carry|wea[rv]\w*|transport\w*|pocket|fit\w*|travel|camp\w*|cook\w*|mount\w*|frame|plug\w*|wireless|humidit\w*|cool\w*")

def clean(s):
    return " ".join(unicodedata.normalize("NFC",s or "").split())

def affirmative(title,pitch,tags,all_versions):
    if context_risk.search(all_versions):
        return None
    joined=title+" "+pitch
    if (item:=component.search(pitch) or component.search(title)) and (detail:=production.search(pitch)) and not re.search(r"\b(?:terrain versions?|choose a scenario|story campaign|comes with rules)\b",all_versions,re.I):
        if detail.span()!=item.span() or item.string is title:
            return "specified component for miniature-scale play or separate gaming hardware",item.group(),detail.group()
    if (item:=miniature.search(pitch) or miniature.search(title)) and (detail:=medium.search(pitch)):
        if not mini_risk.search(all_versions) and (medium.search(title) or scale.search(joined) or miniature.search(pitch)):
            return "specified individual physical or printable miniature models",item.group(),detail.group()
    if (item:=fixed_scene.search(pitch) or fixed_scene.search(title)) and (detail:=medium.search(pitch)):
        if scale.search(joined) and not scene_risk.search(all_versions):
            return "fixed square-grid or model-scale tactical scenery",item.group(),detail.group()
    if (item:=objects.search(pitch) or objects.search(title)) and (detail:=object_components.search(pitch)):
        if not generic_game.search(all_versions) and not re.search(r"\b(?:illustration handbook|coloring handbook|always within reach|hurt(?:ing)? your wallet|get comfy with)\b",all_versions,re.I) and (objects.search(pitch) or artifact_use.search(pitch)) and re.search(r"design|fashion|photo|gadgets|hardware|product|technology|crafts",tags,re.I):
            return "traditional consumer object with described material or physical operation",item.group(),detail.group()
    return None

groups=defaultdict(list)
with out.open("w") as stream:
    for row in map(json.loads,source.open()):
        if row["native_id"] in closed or not row.get("canonical_url") or not row.get("launch_utc"):
            continue
        title,pitch=clean(row.get("title")),clean(row.get("pitch"))
        if len(pitch.split())<6:
            continue
        tags=" ".join([row.get("category") or "",row.get("subcategory") or ""])
        variants=map(clean,row.get("alternate_offer_texts",[]))
        if verdict := affirmative(title,pitch,tags," ".join((title,pitch,*variants))):
            rule,object_,detail=verdict
            row.update(status="excluded_explicit_non_target_offer",rule=rule,
                       offered_object=object_,source_fact=detail)
            row.pop("alternate_offer_texts")
            print(json.dumps(row,ensure_ascii=False),file=stream)
            groups[rule].append([row["native_id"],title,pitch,object_,detail,tags])
rng=random.Random(3107)
qa.write_text(json.dumps({key:{"count":len(value),"sample":rng.sample(value,min(42,len(value)))}
                           for key,value in groups.items()},ensure_ascii=False,indent=2)+"\n")
