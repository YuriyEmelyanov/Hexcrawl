"""Credit source pitches with a concrete medium, use, or fulfillment proposition."""
from collections import Counter
import json
from pathlib import Path
import random
import re
import sys
import unicodedata

out, audit, exclusions, *sources = map(Path, sys.argv[1:])
used = set()
with exclusions.open(encoding="utf-8") as file:
    for row in map(json.loads, file):
        used.add(row["native_id"])

RISK = re.compile(
    r"(?i)\b(?:hex\w*|point.?crawl|maps?|maps?\s|mapmaker|cartograph\w*|terrain|"
    r"sandbox|dungeons?|West Marches|dnd|d&d|5e|d20|tt?rpgs?|rollenspiel|jdr|"
    r"jeux? de rôle|juegos? de rol|table.?top|l[ae]rp|role.?play\w*|game master|"
    r"rulebooks?|pathfinder|mausritter|shadowdark|world.?build\w*|"
    r"interactive fiction|collectible card games?|cards? games?|print.and.play|"
    r"rules systems?|bestiary|miniatures?|dice|scenario|campaign setting|"
    r"regional travel|adventure module|expansion pack|stretch goals?|"
    r"relaunch\w*|reprint\w*|re.iss[u]?e|re.release|previous launch|retry)\b"
)
GAME = re.compile(r"(?i)\b(?:game\w*|playable|play.?test\w*|board\s*game|player character|gamebook|interactive|immersive)\b")
CREATOR = re.compile(
    r"(?i)\b(?:creat\w*|fund\w*|rais\w*|design\w*|mak\w*|produc\w*|"
    r"establish\w*|launch\w*|build\w*|open\w*|showcas\w*|exhibit\w*|"
    r"support\w*|releas\w*|print\w*|offer\w*|preserv\w*|publ\w*|record\w*|"
    r"film\w*|show\w*|prototype\w*|writ\w*|includ\w*|collect\w*|our|my|a series of|a set of)\b"
)
GROUPS = {
    "wearable or decorative merchandise": (
        r"enamel pins?|hard enamel|soft enamel|lapel pins?|embroidered patches?|embroidered hats?|embroidered hoodies?|polo shirts?|custom shirts?|graphic t.?shirts?|graphic tees?|cotton tees?|cotton t.?shirts?|graphic socks|knitted sweaters?|screen printed t.?shirts?|sweatshirts?|tank tops?|pins and stickers|sticker sheets?|vinyl sticker|vinyl decals?|acrylic charms?|phone charms?|phone cases?|pleated skirts?|fashion collection|streetwear collection|clothing brand|clothing line|swimwear collection|swimwear line|earrings? and necklaces?|pendant necklaces?|handmade jewelry|handmade jewellery|wedding rings?|fitted caps?|baseball caps?|snapback caps?|baby clothes|hair extensions?|eyelash extensions?|sunglasses|prescription glasses|optical frames?|faux fur|designer handbags?|leather handbags?|leather pouches?|leather belts?",
        r"copper|silicone|silk|stainless steel|silver|acrylic|cotton|polyester|fabric|plastic|felt|resin|colorways?|colou?r options|wo(?:ol|od)|original art|artwork|designs?|accessorw*|organic|hand.?made|embroiderw*|plush|shirts?|clothw*|straps?|eyeglasses|wear\w*|metals?|matte|foil|shin\w*|emboss\w*|plated|resiz\w*|pack of|set of|collection",
    ),
    "fixed print, literature or illustration": (
        r"illustrated (?:novella|novel|poetry|poems|memoir|history|dictionary)|an illustrated book (?:for young readers|for children|about growing)|comics anthology|comic anthology|comic books?|comic strips?|comic series|web comics?|webcomics?|graphic novels?|picture books?|children.s books?|children.s storybook|audiobooks?|poetry zine|poetry collection|short story collection|collection of short stories|historical novel|romance novels?|literary fiction|speculative fiction|detective novel|thriller novel|novellas?|novelettes?|serialized novel|cozy mystery novel|cookbooks?|poetry book|memoir in|memoir about|a short story exploring|a story (?:for ages|for children|for kids)|ink drawing|watercolou?r print|fine art prints?|lithographic prints?|limited edition prints?|signed prints?|original paintings?|original drawings?|art exhibitions?|art show|pop.?up gallery|wall calendars?|desk calendars?|coloring books?|colouring books?|greeting cards? for|postcard designs?|zoology textbook|school textbook|language workbook|writing workbook|personal journal",
        r"paperbacks?|hardbacks?|hardcover|chapters?|pag(?:e|inated)|book|read\w*|ebook|e.book|illustrat\w*|author|artist|artist.s|poet\w*|photograph\w*|print\w*|color\w*|colour\w*|publ\w*|draw\w*|paint\w*|story|stories|written|writing|paper|literatur\w*|issue|chapbook|gallery|show|series|collect\w*",
    ),
    "standard playing cards or magic apparatus": (
        r"poker.size|poker cards?|standard deck|standard poker|standard playing cards?|54.card deck|52.card deck|52 playing cards|deck of 52|52 cards and|poker.size playing cards|playing cards printed|playing cards by USPCC|cardistry|USPCC|United States Playing Card Company|Cartamundi|Bicycle playing cards|52 standard cards|close.up magic|sleight of hand|magic tricks?",
        r"playing cards|playing card deck|cardistry|edition|aces?|court cards?|jokers?|stock|linen finish|magicians?|magic tricks?|card tricks?|deck|printed|foil|card stock|playing card company|gold",
    ),
    "clearly purposed software": (
        r"dating|microtransactions|flight itinerary|flight booking|video editing|video clips|computer support|appointment scheduling|ride sharing|carpooling|safe driving|property search|rental homes|food delivery|pet shelter|dog owners|file compression|file sharing|cloud storage|document storage|photo backup|real estate listings|medical consultations|patient monitoring|calorie counter|fitness tracking|track workouts|exercise tracker|medical information|mental health support|mindfulness exercises|music production|audio editing|audio plugin|recipe book app|transcription service|search for jobs|freelance jobs|credit report|debt collection|verify identities|graphic designers|mobile app development|software development|website building|web development|email marketing|browser extension|password manager|job interview prep|remote work|job application|team messaging|project management|expense tracking|accounting software|stock trading app|investment portfolio|margin call app|real time translation|online language classes|language exchange|learning platform|school attendance|medical billing|inventory management|productivity tracker|time tracker|order tracking|digital nomads|track your pets|lost property|route planning for cyclists|text.to.speech|voice.recognition|facial recognition|voice translation|photo editing|edit your photos|digital instrument|calculator",
        r"\bapps?\b|\bapplications?\b|software|smartphone|android|ios|web\s*site|mobile|platform|desktop|plugins?|internet|api|browsers?|computer",
    ),
    "screen documentary, cinema or animation": (
        r"cinematography|filmmaker|film school|film production|film crew|film project|film budget|first feature|movie trailer|movie script|filming|film shoot|voice cast|short animation|animated music video|animated cartoon|cartoon series|documentary|based on a true story|video interviews|screenplay|post.production|cinema|sitcom|short movie|web series|feature film|indie film|short film|court.métrage|cortometraje|kurzfilm|documentaire|película|historical documentary|art film|theatrical film|scriptwriter",
        r"filmmak\w*|shoot\w*|film\w*|camera|television|tv\s|actor\w*|director\w*|feature|cinema|scene\w*|crew|festival|screen\w*|footage|documentar\w*|video|editing|editor|interview\w*|animation|short",
    ),
    "food, service, and manufacturing deliverable": (
        r"beer brewing|taproom|beer tasting|beer garden|bottle of|handcrafted tonic|beef jerky|cupcakery|cupcakes|dessert shop|wedding cakes?|grocery store|coffee beans|coffee roaster|espresso|coffee machine|vegan bakery|food carts?|taco stand|local restaurant|ice cream parlor|organic matcha|barbecue restaurant|ceramic mugs?|stoneware mugs?|shaving soap|blade sharpening|knife sharpening|stainless steel bottles?|infuser bottles?|plastic water bottle|waterproof speakers?|mineral sunscreen|stage lighting|LED strings?|furniture maker|modular furniture|wheelchairs?|transportation for|camping cot|yoga studio|pilates studio|bicycle frames?|bicycle tires?|rechargeable light|desk organizer|home storage|office chairs?|phone chargers?|portable speaker|solar powered|home solar|acoustic panels?|electric motor|patent.pending device|weatherproof battery|small engines?|router bits?|workbench|shoe insoles?|cooking stove|gas grill|charcoal grill|camping grill|small batch|handmade soap|handmade pottery|ceramic studio|reusable packag\w*|food grade|cutting board|shipwright|woodturning",
        r"culinary|cooking|kitchen|bread|ingredients?|flavou?r\w*|restaurant|food|small batch|serv\w*|farm\w*|customer\w*|ship\w*|kitchen|cook\w*|food|drinks?|can(?:ned|ning)|bottle\w*|roast\w*|artisan|fibre|fiber|furniture|appliance|workshop|stainl\w*|plastic|steel|modul\w*|metal\w*|portable|prototype|retail|recharg\w*|power\w*|foot\w*|shoe\w*|clothing|outdoors|heating|upgrade|manufactur\w*|personal use|performance|electric\w*|brewing|place to|neighbou?rhood|hand.?made",
    ),
}
rules = {
    name: tuple(re.compile(r"\b(?:" + expr + r")\b", re.I) for expr in pair)
    for name, pair in GROUPS.items()
}
source_counts = Counter()
counts = Counter()
examples = {}
rng = random.Random(20261227)
with out.open("w", encoding="utf-8") as ledger:
    for source in sources:
        with source.open(encoding="utf-8") as f:
            for row in map(json.loads, f):
                i = row["native_id"]
                if i in used:
                    continue
                title, pitch = (unicodedata.normalize("NFC", row[k]) for k in ("title", "pitch"))
                combined = f"{title} {pitch} {row.get('profile_blurb', '')}"
                if len(pitch.split()) < 5 or RISK.search(combined):
                    continue
                for name, (product, context) in rules.items():
                    if name != "standard playing cards or magic apparatus" and GAME.search(combined):
                        continue
                    direct = product.search(pitch)
                    title_hit = product.search(title)
                    scope = context.search(pitch, direct.end()) or context.search(pitch, 0, direct.start()) if direct else context.search(pitch)
                    if title_hit and scope and (CREATOR.search(pitch) or direct):
                        support = scope
                        offer = title_hit
                    elif direct and scope and CREATOR.search(pitch):
                        support = scope
                        offer = direct
                    else:
                        continue
                    row.update(
                        status="excluded_explicit_non_target_offer",
                        rule=name,
                        evidence_phrase=offer.group(),
                        corroborating_pitch=support.group(),
                    )
                    used.add(i)
                    counts[name] += 1
                    source_counts[source.name] += 1
                    print(json.dumps(row, ensure_ascii=False), file=ledger)
                    keep = examples.setdefault(name, [])
                    if len(keep) < 12:
                        keep.append(row)
                    elif (position := rng.randrange(counts[name])) < len(keep):
                        keep[position] = row
                    break
audit.write_text(json.dumps({"rules": counts,"sources":source_counts,"sample": examples},ensure_ascii=False,indent=2)+"\n")
