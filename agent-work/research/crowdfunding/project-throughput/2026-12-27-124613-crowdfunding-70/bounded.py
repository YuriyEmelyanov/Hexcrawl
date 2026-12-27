"""Find campaign offers with a positively identified out-of-scope use."""
from collections import defaultdict
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

source, dest, sample, *prior = map(Path, sys.argv[1:])
credited = {row["native_id"] for path in prior for row in map(json.loads, path.open())}

def rx(terms):
    return re.compile(r"\b(?:"+terms+r")\b", re.I)

risk = rx(
    r"hex(?:es|esque|agonal|crawl\w*|grid\w*|map\w*|plor\w*)?|(?:point|path|node).?crawl|"
    r"cartograph\w*|maps?|overland|wilderness|world[ -]?build\w*|terrain|adventure module|"
    r"role.?play\w*|table.?top|jdr|rollenspiel|ttrpg\w*|rpg\w*|dungeons?|dnd|d&d|5e|d20|"
    r"campaign setting|adventur\w* book|choose your own|gm\s+screen|game master|"
    r"print.and.play|point.and.click|visual novel|atlas|starter set|solo.rpg|storytelling game|interactive story|"
    r"shadowdark|mausritter|pathfinder|osr|sandbox|kingdom generat\w*|gamebook\w*"
)
print_type = rx(
    r"novels?|memoirs?|novellas?|poems?|poetry|literary journal|"
    r"autobiograph\w*|biograph\w*|art books?|picture books?|comic books?|"
    r"comic (?:series|anthology)|comics|webcomics?|graphic novels?|manga|"
    r"children'?s books?|bedtime stor(?:y|ies)|historical fiction|"
    r"romance book|cookbooks?|educational books?"
)
print_detail = rx(
    r"vol(?:ume)?\.?\s*[1-9ivx]+|issues?\s*(?:#\s*)?\d+|paperback|hardcover|hardback|"
    r"illustrat\w*|pages?|full.colou?r|\w+ colou?r printing|printed|"
    r"to print|prints of|editions?|new book|sequel|installments?|"
    r"series of books|published|publish\w+|authors?|printing|"
    r"literary|written by|writing|reading|readers?|"
    r"anthology|recipe\w*|based on my|graphic memoir|follows (?:the|a|an|\w+'s)|"
    r"story about|story of|tells the story|collected|short stories|"
    r"fiction|[/–-] book [1-9]|chapter|fictional|genre|nonfiction"
)
trad_cards = rx(
    r"standard (?:deck|playing cards)|playing cards|playing card deck|"
    r"poker.cards?|poker deck|oracle cards?|oracle decks?|"
    r"tarot deck|tarot cards?|deck of tarot|playing deck|tarot and oracle"
)
cards_detail = rx(
    r"major arcana|minor arcana|foil|silk|soothsaying|divination|poker|court cards|"
    r"casino|[0-9]+.card deck|cardistry|stamped|embossed|themed deck|four suits|"
    r"full (?:colou?r|bleed)|illustrat\w*|standard size|card stock|cardstock|"
    r"colourway|colorway|artwork|designed|artistry|designed by|art by|art deco|"
    r"tuck (?:box|case)|cartomancy|printed by|specialty deck|edition|collectors?"
)
cards_risk = rx(r"encounters?|side.quests?|dice|mechanics|rulebook|game expansion|randomly generat\w*|quest ideas|world creation|npc\w*|game scenario|read an infinite|interactive|read in any order|video games?|uses a deck")
artifact = rx(
    r"noise.cancell\w* headphones|earbuds?|earphones?|bike helmets?|cell phone cases?|"
    r"phone (?:holder|case|mount|charger|stand)|tablet stand|screen protector|"
    r"water spigots?|irrigation system|garden hoses?|beehives?|garden planters?|hummingbird feeders?|"
    r"plush(?:ies| toys?| animals?)|stuffed (?:animals?|toys?)|pet collars?|dog treats?|cat litter|"
    r"key (?:rings?|holder|organizer|organiser)|luggage locks?|carry.on (?:bag|luggage)|"
    r"water bottles?|deodorants?|laundry detergents?|lunch box|lunchbox|grocery bags?|"
    r"mattress|memory foam|weighted blankets?|bath towels?|bed sheets?|"
    r"toothbrush|contact lenses|phone grip|shoelaces?|footwear|hiking boots?|"
    r"fishing rods?|fishing reels?|tennis racket|bike locks?|bike lights?|"
    r"carbon fiber (?:bike|bicycle|helmet)|wall lamps?|wall light|night lights?|"
    r"knife sharpener|fire pit|cooking stove|water filter|whiskey (?:bottle|tumbler)|"
    r"glass bottle|insulated mug|espresso machines?|coffee kettle|coffee grinders?|"
    r"chopping boards?|cutting boards?|bread makers?|safety alarms?|heart rate monitors?|"
    r"dish racks?|kitchen timer|computer stands?|laptop stands?|monitor stands?|"
    r"camera straps?|bicycle rack|longboards?|skateboards?|scooters?|"
    r"air purifier|fountain pen|gel pens?|handmade soap|toilet paper|"
    r"reusable (?:bottle|bag|straw)|packing cubes?|cushions?|bar soap"
)
artifact_detail = rx(
    r"design\w*|practic\w*|deliver\w*|produc\w*|manufactur\w*|creat\w*|support\w*|"
    r"new|made|portable|weight\w*|convenient|\d+\s*(?:mm|cm|inch\w*|mAh)|"
    r"with|adjustable|washable|titanium|steel|plastic|bamboo|glass|"
    r"carbon|wood|rubber|waterproof|nylon|cotton|aluminium|aluminum|silicone|"
    r"recharg\w*|portable|hand.made|organic|travel|battery|leak.proof|"
    r"launch|clip|attaches|fitted|motorized|built.in|foldable|folding"
)
app_channel = rx(r"apps?|website|online platform|mobile platform|mobile service|software|smartphone|iphones?|android|ios|web platform")
app_action = rx(
    r"book (?:your|a|an|the)?\s*(?:hotel|flight|appointment|restaurant|table|taxi|ride)|"
    r"food delivery|order (?:food|meals|groceries)|"
    r"photo edit\w*|video edit\w*|video meetings?|"
    r"buy and sell|online (?:marketplace|store|shop)|social network for|"
    r"meeting scheduling|online dating|find (?:a|your) date|dating (?:app|website)|"
    r"personal finance|track expenses|expense tracker|accept payments|send money|"
    r"group payments|calculate taxes|track inventory|online accounting|"
    r"calorie counter|count calories|meal planner|workout tracker|fitness tracker|"
    r"physical therapy|fitness app|exercise routines?|blood glucose|medication reminders?|"
    r"language learning|learn (?:english|spanish|french|german|japanese|chinese)|"
    r"manage recipes|add recipes|cooking recipes|track (?:your )?sleep|"
    r"car (?:rental|pooling)|ride sharing|virtual mailbox|"
    r"find a handyman|pet care|care facilities|student grades|school homework|"
    r"buy (?:stocks|bitcoin|crypto)|sell (?:stocks|bitcoin|crypto)|"
    r"password manager|contact management|calendar management|"
    r"monitor (?:your )?(?:heart rate|water quality|blood pressure)|"
    r"send (?:email|sms|text messages?)|email marketing|"
    r"music streaming|stream (?:music|videos)|share photos|"
    r"virtual reality meditation|organize your photos|manage appointments|"
    r"mobile application for (?:restaurants|fitness|hospitals|language learning)"
)
app_risk = rx(r"games?|gaming|gamif\w*|quests?|levels?|unlock\w*|players?|characters?|maps?|draw|generation|reference cards")
scale = rx(r"(?:[1-9]\d{1,2})\s*mm|1\s*:\s*(?:6|8|9|10|12|14|16|24|25|32|35|43|48|56|64|72|100|144)")
sculpt = rx(r"figurines?|models?|miniatures?|busts?|sculpts?|sculptures?|soldiers?|collectibles?|display pieces?|replicas?|action figures?")
sculpt_file = rx(r"stl\w*|resin|3d print\w*|printable|sculpt\w*|scale|plastic|pre.supported|paint\w*")
sculpt_region = rx(r"terrain|maps?|hex\w*|cartograph\w*|wilderness|generat\w+|settings?|diorama|modular|adventure|campaign book|game rules|tiles|battle ?maps?|architect\w*|rulebooks?|wards?|city|village|castle|settlement")
mixed = rx(r"multi.platform bundle|scene play|writing is often solitary|rewards include.*games?|our other projects|we also offer|bonus.*(?:rpg|game|setting)|expand.*(?:rpg|map)|character creator|dioramas?")

def clean(s):
    return " ".join(unicodedata.normalize("NFKC",s or "").split())

def choose(title, pitch, all_offers, category):
    text = title+" "+pitch
    if mixed.search(all_offers) or re.search(r"\b(?:relaunch\w*|reboot\w*)\b", all_offers, re.I):
        return None
    if risk.search(all_offers):
        if not sculpt_region.search(all_offers) and scale.search(text) and sculpt.search(text) and sculpt_file.search(pitch):
            return "specified_miniature_model"
        return None
    if trad_cards.search(text) and cards_detail.search(pitch) and not cards_risk.search(all_offers) and not re.search(r"\b(?:board\s+games?|card\s+gameplay|duel oracle|card game|game counter|players?|narrative freedom)\b", all_offers, re.I):
        return "specified_traditional_playing_or_divination_cards"
    if print_type.search(text) and print_detail.search(pitch) and not cards_risk.search(all_offers):
        if not re.search(r"\b(?:games?|software|apps?|interactive|rpg|gamification|gameplay|platform|free with.*pledge|sega|steam|xbox|nintendo)\b", all_offers, re.I) and (re.search(r"publishing|comics|journalism|children.s books|fiction|literary|art books", category, re.I) or print_type.search(pitch)):
            return "specified_fixed_publication"
    if artifact.search(text) and artifact_detail.search(pitch) and not re.search(r"\b(?:games?|players?|gameplay|expansion)\b", text, re.I):
        if artifact.search(pitch) or re.search(r"technology|design|fashion|crafts|hardware|gadgets|product design", category, re.I):
            return "specified_consumer_or_household_item"
    if app_channel.search(text) and app_action.search(text) and not app_risk.search(all_offers):
        if re.search(r"technology|apps|software|web",category,re.I) or (app_action.search(pitch) and app_channel.search(title)) or (app_channel.search(pitch) and app_action.search(title)):
            return "specified_non_game_software_workflow"
    if scale.search(text) and sculpt.search(text) and sculpt_file.search(pitch) and not sculpt_region.search(all_offers):
        return "specified_miniature_model"
    return None

def signature(pitch):
    return " ".join(re.findall(r"[^\W_]+", clean(pitch).casefold()))

ambiguous_pitches = set()
owner = {}
for row in map(json.loads, source.open()):
    fingerprint = signature(row.get("pitch"))
    if len(fingerprint.split()) >= 8 and owner.setdefault(fingerprint,row["native_id"]) != row["native_id"]:
        ambiguous_pitches.add(fingerprint)

groups = defaultdict(list)
holds_path = dest.with_name("kickstarter-bounded-holds.ndjson")
with dest.open("w") as out, holds_path.open("w") as holds:
    for line in source.open():
        row=json.loads(line)
        title,pitch=clean(row.get("title")),clean(row.get("pitch"))
        if row["native_id"] in credited or len(pitch)<20 or not row.get("canonical_url") or not row.get("launch_utc"):
            continue
        variants=[clean(x) for x in row.get("alternate_offer_texts",[]) if isinstance(x,str)]
        category=" ".join([row.get("category") or "",row.get("subcategory") or ""])
        rule=choose(title,pitch," ".join([title,pitch,*variants]),category)
        if not rule:
            continue
        if signature(pitch) in ambiguous_pitches:
            row.update(status="withheld",reason="Same substantial pitch on multiple native IDs. Distinct launch or alias requires source verification.")
            print(json.dumps(row,ensure_ascii=False),file=holds)
            continue
        row.update(status="excluded_explicit_non_target_offer",rule=rule)
        del row["alternate_offer_texts"]
        print(json.dumps(row,ensure_ascii=False),file=out)
        groups[rule].append([row["native_id"],title,pitch,category])

randomizer=random.Random(2712)
data={name:{"count":len(rows),"sample":randomizer.sample(rows,min(len(rows),35))} for name,rows in groups.items()}
sample.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
