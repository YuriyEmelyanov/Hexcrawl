"""Screen archived Kickstarter pitches for a specified deliverable, with contextual holds."""
from collections import Counter, defaultdict
from pathlib import Path
import argparse
import json
import random
import re
import unicodedata


def terms(pattern):
    return re.compile(r"\b(?:" + pattern + r")\b", re.I)


def clean(text):
    return unicodedata.normalize("NFKC", text or "").replace("’", "'")


PROTECTED = terms(
    r"table[ -]?top|role[ -]?play\w*|ttrpg\w*|rpg\w*|jdr|jeux? de r[oô]le|"
    r"juego de rol|rollenspiel\w*|dungeons?|donjons?|mazmorras?|d&d|dnd|"
    r"5e|d20|pathfinder|shadowdark|mausritter|mothership|osr|troika|gurps|"
    r"hexcrawl\w*|hex[ -]?(?:crawl\w*|maps?|grids?|tiles?|based)|"
    r"regional maps?|world maps?|wilderness maps?|fantasy maps?|"
    r"cartograph\w*|map[ -]?makers?|map[ -]?generat\w*|world[ -]?build\w*|"
    r"game[ -]?masters?|campaign settings?|campaign guides?|"
    r"rule[ -]?books?|adventure modules?|solo adventures?|"
    r"choose your own|game[ -]?books?|interactive (?:fiction|story|book)|"
    r"dice|miniatures?|wargam\w*|print.and.play|printable terrain|terrain tiles|"
    r"relaunch\w*|reboot\w*|reprint of our first campaign|"
    r"board[ -]?games?|card[ -]?games?|based on (?:the|a) game|game adaptation|playable|playtest\w*|"
    r"choose what happens|role of the player|character sheets?|character classes?"
)
GROUPS = (
    ("recorded_music", r"music|rock|punk|country & folk|electronic music|faith|jazz|pop|hip.hop|indie rock|"
     r"music videos|metal|world music|r&b|blues|classical music|experimental",
     r"debut album|studio album|full.length album|solo album|new album|"
     r"record (?:my|our|an|the|this) (?:first |second |third |debut )?(?:album|ep)|"
     r"vinyl pressing|vinyl edition|press (?:on |to )?vinyl|"
     r"release (?:my|our|an|the) (?:new |debut )?(?:album|ep)|"
     r"fund (?:my|our|an|the) (?:first |second |new |debut )?(?:album|ep)|"
     r"recording (?:and mixing |and mastering )?(?:my|our|an|the) (?:first |second |new |debut )?(?:album|ep)|"
     r"musicalbum|erstes album|neues album|album musical|"
     r"nouvel album|premier album|deuxi[eè]me album|"
     r"primer [aá]lbum|nuevo [aá]lbum|disco de estudio"),
    ("fixed_screen_work", r"film & video|shorts|documentary|narrative film|movie|"
     r"drama|animation|webseries|horror|comedy|family|experimental|action|romance|"
     r"science fiction|thrillers|television|festivals|faith|film",
     r"short (?:documentary|comedy|drama|horror|animation|thriller) film|"
     r"(?:produce|shoot|finish|fund|direct|edit|premiere|screen|making|"
     r"post.production (?:of|for)|production (?:of|for)) "
     r"(?:my |your |our |a |an |the |this |their )?(?:first |new |latest |upcoming )?"
     r"(?:short |feature |student |independent |animated |documentary )?(?:film|documentary|web series)|"
     r"(?:minute|part|episode) (?:short film|documentary|web series)|"
     r"documentary (?:following|exploring|about|that follows|telling|on the life)|"
     r"court.m[eé]trage|long.m[eé]trage|documentaire sur|"
     r"cortometraje|largometraje|documental (?:sobre|que)|kurzfilm|dokumentarfilm"),
    ("published_narrative_or_art", r"publishing|comics|graphic novels|comic books|webcomics|fiction|"
     r"art books|illustration|anthologies|children.s books|poetry|literary journals|"
     r"picture books|nonfiction|manga|horror|science fiction",
     r"illustrated (?:children.s book|picture book|poetry (?:book|collection)|cookbook)|"
     r"children.s (?:picture|bedtime|story) book|"
     r"(?:debut|first|second|third|new) (?:poetry collection|novel|memoir|comic book|graphic novel)|"
     r"collection of (?:poems|personal essays|watercolor paintings|family recipes|photographs)|"
     r"(?:fantasy|romance|detective|literary|science fiction|historical) novel (?:about|following|set in|in which)|"
     r"(?:a|the|my|our) (?:comic book|graphic novel|picture book) (?:about|that follows|following|telling the story|written by)|"
     r"cookbook (?:with|featuring|of|for|full of)|"
     r"(?:novela gr[aá]fica|c[oó]mic) (?:sobre|de terror|de ciencia ficci[oó]n)|"
     r"livre (?:de recettes|illustr[eé] pour enfants)|recueil (?:de po[eè]mes|de po[eé]sie)|"
     r"bande dessin[eé]e (?:sur|de science.fiction|historique)|kochbuch (?:f[uü]r|mit)"),
    ("specifically_named_physical_offer", r"product design|design|gadgets|"
     r"technology|hardware|fashion|accessories|crafts|wearables|food|drinks|"
     r"cooking|tableware|bacon|coffee|apparel|footwear|furniture",
     r"(?:reusable|insulated|stainless steel|leakproof|collapsible|travel) (?:water bottles?|coffee mugs?|coffee cups?|"
     r"food containers?|tumblers?|lunch boxes?)|"
     r"(?:wireless|bluetooth|noise.canceling|noise.cancelling|bone conduction) (?:earbuds?|headphones?|speakers?)|"
     r"(?:electric|folding|foldable|cargo|commuter) (?:bicycles?|bikes?|e.bikes?|scooters?)|"
     r"(?:solar.powered|portable|magnetic|wireless) (?:phone chargers?|battery chargers?|charging stations?)|"
     r"(?:smartphone|iphone|android|laptop|camera) (?:stands?|mounts?|lenses?|covers?|protectors?|cases?)|"
     r"(?:vegan|full.grain|handmade|handcrafted|minimalist|rfid.blocking) (?:leather )?(?:wallets?|purses?|handbags?)|"
     r"(?:fountain|rollerball|ballpoint|retractable) pens?|"
     r"(?:mechanical|ergonomic|wireless|compact) keyboards?|"
     r"(?:standing|adjustable.height|sit.stand) desks?|"
     r"(?:cast.iron|nonstick|carbon.steel|ceramic) (?:pans?|skillets?|cookware)|"
     r"(?:small.batch|organic|locally sourced|homemade|craft|fermented) "
     r"(?:hot sauce|chocolate|kombucha|cold brew|coffee|cider|beer|pickles|jam|cheese)|"
     r"(?:espresso|coffee) (?:grinder|dripper|roaster|maker|brewer)|"
     r"(?:enamel lapel|hard enamel|soft enamel) pins?"),
    ("fixed_photo_or_stage_work", r"photography|people|nature|photobooks|fine art|"
     r"theater|plays|musical|performance art|dance|live arts|art",
     r"photography (?:exhibition|show|book) (?:of|on|about|featuring)|"
     r"(?:exhibition|collection|series|book) of (?:portrait|street|landscape|"
     r"documentary|black.and.white|wildlife) photograph\w*|"
     r"(?:stage|perform|produce|present|touring) (?:a |an |our |my |the |this )?"
     r"(?:new |original |one.act |off.broadway )?(?:dance performance|stage musical|stage play|puppet show)|"
     r"(?:stage|perform|produce|present) (?:a |an |our |my |the |this )"
     r"(?:new |original |one.act |full.length |theatrical )play (?:about|at|in|by)")
)
EXPLICIT = (
    ("specified audiovisual production",
     r"short film|feature film|indie film|animated series|webseries|docuseries|"
     r"film documentary|documentary film|documentary short|documentary series|"
     r"t\.v\.?(?: series| drama| show)|television (?:series|pilot|show)|"
     r"court.m[eé]trage|long.m[eé]trage|cortometraje|largometraje",
     r"film & video|shorts|documentary|narrative film|movie|drama|animation|"
     r"webseries|horror|comedy|experimental|action|romance|science fiction|thrillers|television|film",
     r"cast|crew|footage|shot|film|director|screen|plot|comedy|drama|horror|thriller|"
     r"comedians?|actors?|pilot|season|episode[s]?|story|survey|interviews?|about|"
     r"character[s]?|financ\w*|shoot\w*|produc\w*|follow\w*|set in|release|"
     r"cinema|montage|tournage|pel[ií]cula|cine|screenshot|documenta\w*|animation"),
    ("specified reading edition",
     r"graphic novel|comic book|picture book|children.s book|"
     r"young adult novel|poetry book|poetry collection|"
     r"cookbook|recipe book|photobook|photo book|autobiograph\w*|"
     r"memoirs?|school yearbook|coffee table book|coloring book|colouring book|"
     r"poetry chapbook|artbook|literary anthology|hardcover novel|fiction novel|"
     r"novela gr[aá]fica|cuento infantil|libro infantil|recueil de po[eè]mes|"
     r"bande dessin[eé]e|[åa]rsbok|bilderbuch|kinderbuch",
     r"publishing|comics|graphic novels|comic books|webcomics|fiction|art books|"
     r"illustration|anthologies|children.s books|poetry|literary journals|"
     r"picture books|nonfiction|manga|horror|science fiction|photography|"
     r"photobooks|art|young adult|crafts|academic|literary spaces|calendars|cookbooks",
     r"print\w*|illustr\w+|story|stories|true life|follows?|poems?|"
     r"read\w+|author\w*|format|book|edition|pages?|recipes?|"
     r"photo\w+|chapter\w*|protagonist|hardcover|paperback|"
     r"publish\w+|vol\.?|paper|volume|copies|about|character\w*|"
     r"celebra\w*|cuentos?|enfants?|livre|pages?|auteurs?|textos?|edici[oó]n"),
    ("specified household or professional object",
     r"(?:water|drinking|spray|feeding|wine) bottles?|"
     r"coffee (?:mugs?|cups?|makers?|grinders?)|"
     r"reusable (?:bottles?|bags?|straws?|cups?)|"
     r"(?:electric|manual|self.cleaning) (?:toothbrush\w*|shavers?|"
     r"hair trimmers?|window cleaners?|vacuum cleaners?)|"
     r"(?:window|curtain|camera|guitar|violin|bass|plant|bike|bicycle|steering|laptop|"
     r"phone|tablet|microphone|car|headphone|car seat|kitchen) (?:stands?|mounts?|"
     r"holders?|hangers?|racks?|straps?|covers?)|"
     r"(?:hair|beard|nose|grass|hedge) trimmers?|"
     r"(?:food|cutlery|spice|recycling|pantry) organi[sz]ers?|"
     r"(?:sprinkler|irrigation|water filtration|home alarm|home security|hail protection|"
     r"battery monitoring|indoor lighting|solar heating|filtration) systems?|"
     r"car dashboard|windshield wipers?|wall clocks?|wristwatches?|"
     r"walking sticks?|bike lights?|cycling helmets?|pet harness\w*|"
     r"dog collars?|cat litter boxes?|pet (?:feeders?|cameras?)|"
     r"wedding dresses|running shoes|yoga pants|yoga mats?|sports bras?|wool socks?|"
     r"hair brushes|shaving brushes|outlet covers|phone charger\w*|"
     r"bed sheets?|duvet covers?|yoga mats?|dining tables?|dining chairs?|"
     r"bike saddles?|hiking boots|kayak paddles|ski goggles|"
     r"shirt press|clothes pegs|"
     r"kitchen knives|pocket knives|cutting boards?|solar lanterns?|"
     r"car phone mounts?|stand.up paddleboards?|"
     r"laptop sleeves?|camera bags?|instrument cases?|guitar pedals?|"
     r"guitar pick[s]?|musical instrument strings?|guitar amps?|"
     r"baking trays?|pencil cases?|baby carriers?|"
     r"fidget (?:toys?|spinners?)|"
     r"leather wallets?|tote bags?|earbud[s]?|espresso machines?|"
     r"shaving razors?|clothes steamers?|floor lamps?|desk lamps?|"
     r"guitar straps?|home speakers?|audio amplifiers?|"
     r"safety vests?|motorcycle jackets?|ski boots",
     r"design|product design|technology|hardware|gadgets|apps|sound|diy electronics|"
     r"crafts|fashion|accessories|wearables|apparel|footwear|furniture|"
     r"stationery|art|diy|pet supplies|equipment|woodworking|3d printing",
     r"portable|reusable|easy|adjustable|space|wash\w*|store|storage|"
     r"travel|leather|stainless|steel|plastic|wood\w*|"
     r"shape|fabric|mount\w*|install\w*|manufact\w*|designed|system|"
     r"phone|cable|usb|solar|power|energy|char\w*|protect\w*|"
     r"secure|strong|sturdy|magnetic|improve\w*|function\w*|"
     r"carry\w*|fold\w*|connect\w*|sensor|outdoor|"
     r"handmade|handcraft\w*|mechanical|style|lightweight|waterproof|"
     r"bottles?|clothes|machine|home|camera|wireless|compact|guitar|measure"),
    ("specified consumer or business service",
     r"(?:expense tracking|accounting|bookkeeping|photo editing|appointment booking|"
     r"food ordering|online ordering|grocery delivery|job search|job posting|"
     r"food delivery|pet care|health tracking|workout tracking|fitness tracking|"
     r"calorie tracking|car rental|car sharing|ride sharing|language learning|"
     r"medication reminder|restaurant booking|calendar scheduling|course booking) "
     r"(?:apps?|platforms?|sites?|websites?|software|services?|tools?)|"
     r"(?:e\.commerce|freelance) (?:platforms?|marketplaces?|websites?)|"
     r"(?:food|catering|grocery|express food) delivery service",
     r"technology|apps|web|software|design|product design|"
     r"journalism|publi[csh]\w*|community|food|small business|mobile games",
     r"food|restaurant|customers?|business|order|sales|company|companies|"
     r"learning|training|health|device|users?|market|deliver|android|ios|"
     r"payment|buyers?|sellers?|client|fitness|track|account|manage|partners?|"
     r"reservation|schedule|booking|maintenance|transport|grocery|online|"
     r"remind|smartphone|workout\w*|apps?|platform|service"),
    ("concrete music release",
     r"(?:music|debut|studio|recording|solo|vinyl|punk|rock|hip hop|rap|"
     r"country|singer.songwriter|gospel|jazz|piano|guitar|folk) (?:album|ep)|"
     r"vinyl (?:record|pressing)|albums? on vinyl|compilation (?:album|record)|"
     r"vinyl lp|premier album|nouvel album|primer [aá]lbum",
     r"music|rock|punk|country & folk|electronic music|faith|jazz|pop|hip.hop|indie rock|"
     r"music videos|metal|world music|r&b|blues|classical music|experimental|"
     r"art|performance art|sound|film & video",
     r"music|songs?|audio|mixing|studio|record\w*|releas\w*|"
     r"artwork|produ\w*|bands?|guitar|vocals?|violins?|piano|"
     r"track\w*|pressing|vinyl|musique|chansons?|m[uú]sica|canciones"),
)

EXPLICIT += (
    ("dated event or public performance with described activity",
     r"film festival|music festival|dance festival|theatre festival|theater festival|"
     r"food festival|concert series|benefit concert|live concert|charity concert|"
     r"opera performance|theater performance|theatre performance|dance recital|"
     r"one.act play|stage production|musical production|children.s theatre|"
     r"art exhibition|solo exhibition|gallery exhibition|art installation|"
     r"film screenings?|theatrical production|community theatre|"
     r"open air cinema|dance residency|filmmaker showcase",
     r"theater|plays|art|performance art|dance|film & video|experimental|events|"
     r"public art|installations|community|festivals|food|photography|music|live arts",
     r"perform\w*|concert|actors?|venue|choir|orchestra|artists?|attendee\w*|cast|"
     r"opening|stage|curat\w*|museum|photograph\w*|danc\w*|show|gallery|exhibit\w*|"
     r"screen\w*|public|fund\w*|ticket\w*|audiences?|install\w*|ballet|showing"),
    ("numbered comics publication",
     r"(?:issues?|chapters?) (?:#\s*)?\d+(?=[\s:;,.!?#]|$)|"
     r"(?:comic|webcomic|manga) (?:series|collection|anthology)|"
     r"(?:volume|vol\.|tome) (?:#\s*)?(?:[1-9]\d?|[IVX]{1,5})(?=[\s:;,.!?#]|$)|"
     r"(?:comic|manga) (?:one.shot|annual|special)|"
     r"#\d+\s*(?:\(\d+\)|[–-]\s*\d+)",
     r"comics|graphic novels|comic books|webcomics|manga|illustration|anthologies",
     r"comics?|manga|readers?|graphic|illustr\w+|drawing|ink\w*|pages?|"
     r"panels?|lettered|writing|paperback|writer|reprint\w*|first issue|"
     r"this issue|new issue|comic series|printed|printing|written by|"
     r"creator.owned|superhero|hardcover"),
    ("identified video or podcast production",
     r"(?:video|audio|investigative|history|interview|comedy|travel|educational|"
     r"documentary|news|weekly|music|journalism|science|fiction|literary) "
     r"(?:podcasts?|web series|video series|video channels?|"
     r"radio documentary|radio show|radio program)|"
     r"youtube (?:series|channels?|videos?)|"
     r"independent (?:podcasts?|radio (?:station|show))",
     r"publishing|radio & podcasts|journalism|film & video|comedy|technology|"
     r"podcasts|webseries|video|web|education|fiction|television",
     r"host\w*|topics?|interview\w*|repor\w+|document\w+|producer\w*|"
     r"episodes?|studio|listen\w*|record\w*|sound|microphon\w*|"
     r"music|public|equipment|series|education|subscribers?|"
     r"viewers?|questions?|research\w*|informat\w*|explor\w*|weekly"),
    ("concrete manufacture, culinary shop, or community facility",
     r"animal rescue (?:centre|center|shelter)|wildlife (?:rehab\w*|rescue) (?:centre|center)|"
     r"community (?:food bank|bakery|garden|kitchen|library)|"
     r"farmer.s market|local brewery|neighborhood caf[eé]|"
     r"specialty coffee shop|vegan bakery|vegan restaurant|coffee roastery|"
     r"ice cream shop|ice cream parlor|commercial kitchen|"
     r"woodworking shop|makerspace|bike repair shop|bicycle workshop|"
     r"school playground|wheelchair ramp|"
     r"classes for children|after.school programming|printing press",
     r"food|community|crafts|small business|restaurants|farms|farmer.s markets|"
     r"publishing|journalism|technology|art|design|architecture|"
     r"education|spaces|public art|drinks|bacon|vegan|cookbooks",
     r"start\w*|rent\w*|expand\w*|establish\w*|build\w*|"
     r"produce\w*|creat\w*|support\w*|staff\w*|develop\w*|"
     r"equipment|furniture|fund\w*|open\w*|launch\w*|ingredients|"
     r"artisans?|craft\w*|bak\w*|cooking|serving|repairs?|"
     r"families|community|kids|donat\w*|training"),
    ("specified garment, ornament, or display article",
     r"enamel (?:pins?|badges?)|tote bags?|bumper stickers?|"
     r"zipper pulls?|embroidered (?:patches|badges|hats|shirts)|"
     r"leather (?:bags?|backpacks?|straps?|belts?|bracelets?|necklaces?)|"
     r"screen.printed (?:shirts?|t.shirts?|hoodies|posters?|totes?)|"
     r"silk scar\w+|wool sweaters?|baseball caps?|athletic socks?|"
     r"hooded sweaters?|wedding gowns?|"
     r"scented candles?|soy (?:wax )?candles?|"
     r"(?:wall|art|photographic|typographic|minimalist|decorative) prints?|"
     r"(?:concert|film|movie|motivational) posters?|wallchart",
     r"fashion|accessories|apparel|product design|design|wearables|jewelry|"
     r"art|painting|mixed media|public art|digital art|crafts|illustration|"
     r"graphic design|photography|photobooks|print|stationery|conceptual art",
     r"design\w*|produc\w*|print\w*|hand.made|"
     r"made of|crafted|wax|craft\w*|fabric|cotton|color\w*|colour\w*|"
     r"stitch\w*|scent\w*|material|silkscreen|foil|edition|"
     r"draw\w*|artwork|artist|poster|display|artist|jewel\w*|leather|"
     r"embroider\w*|enamel|minimal\w*|frame\w*|handmade"),
)
SPECIFIED = [(name, terms(purpose), set(categories.split("|")), terms(detail))
             for name, purpose, categories, detail in EXPLICIT]
COMPILED = [(name, set(categories.split("|")), terms(pattern))
            for name, categories, pattern in GROUPS]


def classify(row):
    title, pitch = (clean(row.get(k)) for k in ("title", "pitch"))
    offers = [title, pitch, clean(row.get("profile_blurb")), *(clean(x) for x in row.get("alternate_offer_texts", []))]
    category = clean(row.get("category")).lower().split("/")[-1]
    subcategory = clean(row.get("subcategory")).lower()
    categories = {category, subcategory}
    if not row.get("launch_utc") or not row.get("canonical_url") or len(pitch.split()) < 4:
        return None
    scan = " ".join(offers)
    for rule, eligible, pattern in COMPILED:
        if eligible.isdisjoint(categories):
            continue
        if match := pattern.search(pitch):
            return verdict(row, scan, rule, match.group(), None)
    for rule, pattern, eligible, detail in SPECIFIED:
        if eligible.isdisjoint(categories):
            continue
        match = pattern.search(pitch)
        remainder = pitch
        if match:
            remainder = pitch[:match.start()] + " " + pitch[match.end():]
        else:
            match = pattern.search(title)
        if match and (fact := detail.search(remainder)):
            return verdict(row, scan, rule, match.group(), fact.group())
    return None


def verdict(row, scan, rule, offer, corroboration):
    conflict = PROTECTED.search(scan)
    status = "hold_conflicting_scope_signal" if conflict else "excluded_explicit_non_target_offer"
    return dict(row, status=status, rule=rule, offered_object=offer,
                source_fact=corroboration, hold_signal=conflict.group() if conflict else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    groups = defaultdict(list)
    counts = Counter()
    with args.archive.open() as archive, (
        args.output / "kickstarter-concrete-deliverables-decisions.ndjson"
    ).open("w") as decisions, (
        args.output / "kickstarter-concrete-deliverables-holds.ndjson"
    ).open("w") as holds:
        for line in archive:
            row = json.loads(line)
            counts["input"] += 1
            result = classify(row)
            if result is None:
                continue
            key = result["status"]
            counts[key] += 1
            destination = holds if key.startswith("hold") else decisions
            destination.write(json.dumps(result, ensure_ascii=False) + "\n")
            groups[(key, result["rule"])].append([
                result["native_id"], row["title"], row["pitch"], result["offered_object"], result["hold_signal"]
            ])
    rng = random.Random(143535)
    audit = {"/".join(key): {"count": len(rows), "sample": rng.sample(rows, min(len(rows), 34))}
             for key, rows in groups.items()}
    (args.output / "classification-audit.json").write_text(json.dumps(
        {"counts": counts, "groups": audit}, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
