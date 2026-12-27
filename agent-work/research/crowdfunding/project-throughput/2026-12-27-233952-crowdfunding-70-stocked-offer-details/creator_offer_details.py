"""Screen positively identified funds uses against the historical crowdfunding ledger."""
import argparse
from collections import Counter, defaultdict

import gzip
import json
from pathlib import Path
import random
import re
import unicodedata
from urllib.parse import urlsplit

import reconcile


def pattern(expression):
    return re.compile(r"\b(?:" + expression + r")\b", re.I)


def clean(text):
    return " ".join(unicodedata.normalize("NFKC", text or "").translate(str.maketrans({
        "’": "'", "‘": "'", "–": "-", "—": "-", "“": '"', "”": '"'
    })).split())


TARGET = pattern(
    r"rpgs?|ttrpgs?|tt?jrpg|role[ -]?play(?:ing|er)?|d[&n]d|dungeons? (?:&|and) dragons?|"
    r"hexcrawls?|hex[ -]?(?:map|grid|tiles?|es)|hexa?gons?|hexagonal|map(?:s|maker|ping)?|"
    r"cartograph\w*|point.?crawl|dungeon\w*|wargam\w*|tabletop|table.?top|"
    r"game(?:s|books?|play|board)?|lore|world[ -]?build\w*|sandbox|adventur\w*|"
    r"game[ -]?master\w*|fantasy|sci[ -]?fi|open world|campaign (?:setting|mode|system|play)|"
    r"zine(?:quest|month)|rules[ -]?lite|OSR|OSRIC|DCC|OSE|5e|pathfinder|shadowdark|mausritter|"
    r"juegos? (?:de rol|de mesa)|jeu[x]? (?:de rôles?|de plateau)|rollenspiel|brettspiel|"
    r"jogos? (?:de mesa|de interpretação)|cartografia|gioch[io] di ruolo|"
    r"stretch goals?|also (?:includes|comes with|features)|"
    r"plus (?:the |our |a |an )?(?:book|rules|campaign|expansion|map|game|tool)|"
    r"rewards? (?:include|feature)|companion (?:book|app)|packaged with|launch\w* again|"
    r"\brelaunch\w*|second crowdfunding campaign|previous crowdfund\w*|previous Kickstarter"
)
FAMILIES = (
    ("craft_bundle",
     r"enamel pins?|acrylic charms?|vinyl decals?|vinyl stickers?|sticker sheets?|"
     r"washi tapes?|embroidered patches?|die.cut stickers?|metal keychains?|acrylic keychains?",
     r"sticker sheets?|keychains?|bookmarks?|vinyl|washi tape|enamel|glitter|embroidery|"
     r"embroidery thread|iron[ -]on|rubber backing|glossy|matte|laser[ -]cut|"
     r"shaker charm|magnets?|acrylic charms?|sew[ -]on|gold plat\w*|"
     r"(?:pin|sticker|keychain|charm) designs?|"
     r"set of [\w-]+|choose (?:your|from)|(?:set|pack|bundle|collection) of",
     r"promotional (?:perk|gift)|add.on only|digital download"),
    ("garment_or_wearable",
     r"t[ -]shirts?|graphic tees?|hoodies?|rain jackets?|wool socks?|vegan leather (?:shoes|boots)|"
     r"leather wallets?|women's (?:leggings|activewear)|sports bras?|wedding dresses?|"
     r"lapel pins?|running shoes?|swimwear|winter coats?|reusable cloth (?:pads?|diapers?)",
     r"organic cotton|supima cotton|merino wool|machine[ -]wash\w*|sewn|size (?:chart|range)|"
     r"hand[ -]dyed|quick[ -]dry\w*|water[ -]?proof|moisture[ -]wick\w*|tailored fit|"
     r"full[ -]grain leather|embroider\w*|screen[ -]print\w*|bamboo fabric|"
     r"adjustable straps?|hand[ -]stitched|high[ -]waisted|stainless steel|lining|sustainable fabric",
     r"shirt or any other reward"),
    ("physical_household_object",
     r"toilet paper dispensers?|wall hooks?|door mats?|outdoor stools?|"
     r"countertop (?:composters?|containers?|stands?)|coffee roasters?|espresso (?:makers?|machines?)|"
     r"coffee (?:mugs?|grinders?|filters?)|wooden cutting boards?|"
     r"ceramic (?:planters?|mugs?|bowls?|tableware)|cast[ -]iron (?:pans?|skillets?)|"
     r"water bottles?|knife sharpeners?|bread knives|desk organizers?|scented candles?|"
     r"wind chimes?|air purifiers?|oil diffusers?|desk lamps?|lunch ?boxes?|spice racks?|"
     r"chopping boards?|grow kits?|plant pots?|grocery bags?|beeswax wraps?|"
     r"portable (?:stoves?|grills?|ovens?|canopies)|lampshades?|bath towels?",
     r"wash\w*|dishwasher|countertop|hand[ -]thrown|hand[ -]made|hand[ -]crafted|"
     r"stainless steel|ceramic glaze|temperature|electric(?:ally)?|chargeable|"
     r"waterproof|reusab\w*|insulated|organize|fits in your|food safe|"
     r"motion sens\w*|recycled (?:plastic|bottles|wood)|air flow|cordless|"
     r"flame|melt|cast in|sticks to|pour[ -]over|brews?|magnetic|steam|"
     r"keeps? (?:your|water|food|coffee|tea)|prevents? spills?|mods? temperature",
     r"weapon|self[ -]defen[cs]e"),
    ("street_sport_or_vehicle_hardware",
     r"truck racks?|tailgate ramps?|motorcycle luggage|bike (?:lights?|racks?|locks?|trailers?|bells?|lanterns?)|"
     r"bicycle (?:racks?|locks?|trailers?|lights?|stands?|pedals?)|cycling (?:helmet|shoes)|"
     r"car (?:seat organizer|trash cans?|sunshade|wipers?)|"
     r"skateboard decks?|skateboard trucks?|golf (?:bags?|training aids?)|"
     r"climbing ropes?|tent stakes?|tent poles?|camping chairs?|fishing reels?|"
     r"surfboard (?:racks?|bags?)|kayak paddles?|running belts?|"
     r"hiking poles?|camping hammocks?|swimming goggles?|exercise mats?",
     r"mount\w*|fold\w*|steel|titanium|waterproof|carbon fiber|weather.proof|"
     r"visibility|USB|vehicle|stows?|fits? (?:any|most|the|your)|adjust\w*|weight limit|"
     r"traction|pockets?|carry|carries|hands[ -]free|ergonomic|shock[ -]absor\w*|"
     r"lightweight|carrying capacity|keeps? (?:your|the)|temperature|insulat\w*",
     r"miniatur\w*|figurine|cosplay|combat"),
    ("specific_production_equipment",
     r"camera (?:rigs?|gimbals?|mounts?|tripods?|sliders?|lenses|straps?|bags?)|"
     r"DSLR (?:microphones?|cages?|rigs?)|lens filters?|camera flash triggers?|"
     r"film scanners?|studio monitors?|MIDI (?:controllers?|keyboards?)|"
     r"guitar (?:pedals?|pickups?|straps?|stands?|amplifiers?)|headphone amplifiers?|"
     r"studio (?:microphones?|headphones?|mixers?)|"
     r"camera lens adapters?|soldering stations?|jeweler.?s loupes?",
     r"ISO|aperture|light meter|lens|folds|aluminum|lens mount|stabili[sz]\w*|"
     r"camera gear|shutter|compatible with|aluminium|"
     r"XLR|distortion|volume controls?|audio (?:input|output)|"
     r"signal chain|microphone|USB.C|driver|mount\w*|brightness|tone|"
     r"circuit|solder\w*|detachable|magnif\w*",
     r"toy|digital tabletop"),
    ("real_person_benefit",
     r"animal shelters?|dog shelters?|cat rescues?|wildlife rehabilitation|"
     r"breast cancer treatment|medical bills|spinal surgery|"
     r"school meals?|food pantr(?:y|ies)|community gardens?|"
     r"well[ -]water system|clean water wells?|wheelchairs?|hearing aids?|assistance dogs?",
     r"feed|neuter|spay|foster|vaccin\w*|veterinar\w*|rescue|rehabilitat\w*|"
     r"buy|building|build|install|open|renovat\w*|improv\w*|donat\w*|equipment|"
     r"treated|treatment|recover\w*|operati\w*|pay (?:for|off)|"
     r"families|community|students|schoolchildren|drinking water",
     r"story about|documentary|children's book|animation|short film|fiction"),
    ("exhibition_or_print",
     r"gicl[eé]e prints?|photography books?|fine art prints?|screen[ -]printed posters?|"
     r"photo[ -]?books?|art exhibition|solo exhibition|gallery exhibition|photography exhibition|"
     r"linocut prints?|letterpress (?:prints?|postcards?)|"
     r"wall calendars?|desk calendars?|film photograph\w*|"
     r"embroider\w* kits?|crochet patterns?|sewing patterns?|rubber stamp\w* kits?",
     r"acid[ -]free|museum|artist|numbered|signed|framed|ink pads?|hand[ -]printed|"
     r"gallery|canvas|wide format|color photos?|black[ -]and[ -]white|"
     r"printed on|on paper|risograph|gicl[eé]e|illustrat\w*|"
     r"printed edition|negative film|transport|looms?|woods?|threads?|wool|"
     r"pressing|linen|original photographs?|colour prints?",
     r"just a dream|stretch goal"),
    ("personal_care_or_food",
     r"ice cream(?: truck| parlo[u]?r)?|shaved ice|artisan chocolate|sourdough (?:bread|starter)|"
     r"craft (?:coffee|tea|chocolate)|vegan snacks?|gluten[ -]free (?:bread|cake|snacks?|cookies?)|"
     r"cookie mixes?|hot sauces?|chili sauces?|seasoning blends?|cold brew|sparkling water|"
     r"olive oil soap|shampoo bars?|lip balms?|moisturizing creams?|beard oils?|"
     r"fruit jams?|maple syrups?|homemade pasta|pasta sauces?",
     r"hand[ -]made|small[ -]batch|ingredients?|roasted|ground beans|"
     r"cold[ -]pres\w*|vegan|sugar[ -]free|recipes?|"
     r"mint |lavender|coconut oil|made with |flavou?r|serv(?:e|ed|ing)|"
     r"sold in jars?|bottl\w*|brewing|extract|hand[ -]poured|"
     r"hot days|frozen|locally sourced|chili peppers?",
     r"video|cooking (?:class|show)|children's book|documentary|food (?:photograph\w*|podcast)"),
    ("public_space_or_local_trades",
     r"bakery|yoga studio|recording studio|barbershop|hair salon|bike repair shop|"
     r"caf[eé]|restaurant|community kitchen|commercial kitchen|"
     r"farmers? market|public library|community theatre|local museum|tool library|"
     r"community center|community centre|community workshop|coffee truck|food truck|"
     r"street food stand|mobile coffee bar|bike repair cafe",
     r"lease (?:a|our|the) |pay (?:our|the) rent|rent (?:a|our|the) |"
     r"buy (?:a|the|our) (?:truck|kiln|oven|equipment|building|venue|roaster)|"
     r"replace (?:our|the|a) (?:truck|equipment|espresso machine|oven)|"
     r"open (?:a|our|the) (?:shop|caf[eé]|bakery|studio|restaurant|first|new|community)|"
     r"renovat\w*|remodel\w*|rebuild\w*|outfit (?:our|the) |restore (?:our|the) |"
     r"new location|serv(?:e|ing) (?:food|coffee|meals|our community|the neighbourhood)|"
     r"dedicated (?:brick.and.mortar|space)|moving (?:to|into) (?:a|our) |kitchen equipment|"
     r"second oven|espresso machine|bricks and mortar|new storefront",
     r"story set in|documentary|video|monopoly|cafe simulator|educational app"),
    ("explicit_commemorative_object",
     r"plush(?:ie| toy| toys| dolls?| animals?)|stuffed animals?|collectible soft toys?|"
     r"art dolls?|pillow covers?|decorative cushions?|"
     r"custom mugs?|ceramic ornaments?|hanging ornaments?|"
     r"handcrafted figurines?|crochet dolls?|nursery mobiles?|wall tapestries?",
     r"hand[ -]sewn|hand[ -]stitched|fleece|cotton|velvet|polyester|stuffing|"
     r"stuffed with|needle felt\w*|squish\w*|embroider\w*|child.safe|"
     r"washable|tissue paper|gift box|gift for|hand[ -]painted|glaze|sublimat\w*|"
     r"blanket|desk display|cushion covers?|wrapped|hung|kid.s room|"
     r"(?:[0-9]+|ten|six|eight) (?:inch|cm)|made of felt|hand[ -]crafted",
     r"rpg|battle|miniatures?|scenery|model kit|for play|terrain|compatible with|dollhouse"),
    ("learning_or_transaction_software",
     r"(?:smartphone|mobile|iPhone|android|web) app(?:lication)?s?|"
     r"online marketplace|mobile platform|online (?:class|course|workshop)|"
     r"online scheduling service|educational website|"
     r"language[ -]learning app|online learning platform",
     r"order (?:food|meals?|a taxi)|book (?:an appointment|tables?|restaurants?)|"
     r"track (?:calories|expenses|workouts?|invoices|mileage|water intake)|"
     r"take (?:lessons|classes)|preschool|learn (?:French|German|Spanish|Mandarin|Japanese|to cook|"
     r"to drive|to knit)|find (?:doctors?|tutors?|parking spaces?)|"
     r"sales dashboard|appointment booking|stock prices|hotel booking|"
     r"sell (?:clothes|artwork|furniture|food)|"
     r"buy (?:groceries|clothes)|connects? (?:buyers? and sellers?|patients? and doctors?)|"
     r"monitor (?:blood pressure|electricity consumption)",
     r"entertainment|virtual reality|augmented reality|programming language"),
    ("recorded_or_performed_work",
     r"debut albums?|studio albums?|music videos?|vinyl records?|vinyl singles?|"
     r"soundtrack albums?|full[ -]length documentaries|feature documentaries|"
     r"short films?|documentary films?|narrative films?|"
     r"one[ -](?:man|woman) shows?|dance performances?|"
     r"chamber (?:concerts?|music recital)|classical recital|stage musicals?",
     r"cinematograph\w*|screenplay|director|camera operator|"
     r"principal photography|post[ -]production|film festival|cast and crew|"
     r"studio time|studio recording|has composed|professional musicians?|"
     r"mixing|mastering|album recording|audio engineering|musical instruments?|"
     r"orchestra|dance company|choreograph\w*|opera house|theatre rehears\w*|"
     r"mastered for vinyl|vinyl pressing|DVD|edited footage|original songs?",
     r"animated series and|based on a game"),
    ("printed_instruction_or_fixed_reading",
     r"printed cookbooks?|children's picture books?|photographic memoirs?|"
     r"contemporary romance (?:novels?|hardcovers?|series)|"
     r"memoirs?|autobiograph(?:y|ies)|"
     r"recipe books?|poetry collections?|poetry chapbooks?|bilingual (?:flashcards?|picture books?)|"
     r"(?:grammar|language) workbooks?|music instruction books?|piano method books?|"
     r"home sewing manuals?|art instruction books?|knitting workbooks?",
     r"hardcovers?|paperback|reissue|edition|printer|printed|"
     r"pages?|readers?|edited by|recipes? for|(?:family|vegan|easy) recipes|"
     r"illustrat\w*|binding|release|self[ -]publish\w*|"
     r"book cover|publication|authors?|volumes?|students?|vocabulary|"
     r"(?:learn|teach) (?:to |French|Spanish|German|Russian|English)|"
     r"flashcards?|phonics|personal journey|tells? the story",
     r"interactive fiction|choose your own|writing prompts"),
)
RULES = [(name, pattern(noun), pattern(use), pattern(veto)) for name, noun, use, veto in FAMILIES]
NATIVE_ROUTE = re.compile(r"/projects/[^/]+/[^/]+/?$")


def supported_route(row):
    url = urlsplit(row.get("canonical_url") or "")
    when = row.get("launch_utc") or ""
    if (url.hostname in {"www.kickstarter.com", "kickstarter.com"} and NATIVE_ROUTE.fullmatch(url.path)
        and "2010-01-01" <= when[:10] < "2026-12-04"
        and (row.get("state") or (row.get("archive_member") and row.get("source_csv_line")))):
        return url.path.casefold().rstrip("/"), when[:10]
    return None


def classify(row):
    title, pitch = (clean(row.get(key)) for key in ("title", "pitch"))
    safe_text = " ".join((title, pitch, clean(row.get("profile_blurb")),
                          *(clean(piece) for piece in row.get("alternate_offer_texts", []))))
    if not pitch or title.casefold() == pitch.casefold() or len(set(pitch.casefold().split())) < 7 or TARGET.search(safe_text):
        return None
    joined = title + " " + pitch
    matches = []
    for label, nouns, use, veto in RULES:
        item = nouns.search(joined)
        if not item or veto.search(safe_text):
            continue
        independent = [hit for hit in use.finditer(joined)
                       if not (item.start() < hit.end() and hit.start() < item.end())]
        evidence = next((hit for hit in independent
                         if len(title) < max(item.end(), hit.end())
                         and abs(hit.start() - item.start()) <= 210
                         and hit.group().casefold() not in item.group().casefold()), None)
        if evidence:
            matches.append((label, item.group(), evidence.group()))
    if len(matches) != 1:
        return None
    rule, item, detail = matches[0]
    return {"rule":"stocked_concrete_funded_offer_"+rule, "named_offer":item,
            "original_scope_witness":detail, "status":"excluded_explicit_non_target_offer"}


def write_ndjson(path, values):
    with path.open("w") as out:
        for record in values:
            print(json.dumps(record, ensure_ascii=False), file=out)


def rows(path):
    with path.open() as file:
        yield from map(json.loads, file)


def main(args):
    with gzip.open(args.output / "legacy-credited-native.json.gz", "rt") as source:
        accepted = {int(n) for n in json.load(source)}
    _, old = reconcile.replay(args.repo, args.previous)
    accepted.update(int(n) for p, n in old if p == "Kickstarter")
    seen, signatures, offers = {}, defaultdict(set), {}
    collisions, vetoed = set(), set()
    counts = Counter()

    for path in args.frames:
        for position, row in enumerate(rows(path), 1):
            ident = row["native_id"]
            counts["input_rows"] += 1
            if row["platform"] != "Kickstarter" or ident in accepted:
                counts["already_credited_rows"] += 1
                continue
            identity = supported_route(row)
            if identity is None:
                counts["invalid_canonical_identity_or_period"] += 1
                continue
            if seen.setdefault(ident, identity) != identity:
                collisions.add(ident)
            text = (clean(row.get("title")), clean(row.get("pitch")))
            if all(text) and len(text[1]) >= 50:
                signatures[text[1].casefold()].add(ident)
            variants = " ".join(clean(x) for x in (*text,row.get("profile_blurb"),*row.get("alternate_offer_texts", [])))
            if TARGET.search(variants):
                vetoed.add(ident)
                continue
            decision = classify(row)
            if decision:
                result = {**row, **decision, "source_frame": path.name, "source_frame_row": position}
                if ident not in offers or len(result["pitch"]) > len(offers[ident]["pitch"]):
                    offers[ident] = result

    route_matches = defaultdict(set)
    for ident, (route, _) in seen.items():
        route_matches[route].add(ident)
    collisions.update(ident for keys in route_matches.values() if len(keys) > 1 for ident in keys)
    collisions.update(ident for keys in signatures.values() if len(keys) > 1 for ident in keys)
    retained = [row for ident, row in sorted(offers.items()) if ident not in collisions | vetoed]
    held = [{**row, "reason":"identity_or_possible_mixed_scope"}
            for ident, row in sorted(offers.items()) if ident in collisions | vetoed]
    write_ndjson(args.output / "kickstarter-offer-detail-provisional.ndjson", retained)
    write_ndjson(args.output / "kickstarter-offer-detail-holds.ndjson", held)
    grouped = defaultdict(list)
    for row in retained:
        grouped[row["rule"]].append(row)
    rng = random.Random(4497)
    sample = []
    for rule, group in sorted(grouped.items()):
        pick = rng.sample(group, min(len(group), args.samples_per_rule))
        sample.extend({key:r[key] for key in (
            "native_id","title","pitch","rule","named_offer","original_scope_witness","canonical_url")} for r in pick)
    write_ndjson(args.output / "quality-sample.ndjson", sample)
    counts.update(unresolved_native_with_verified_route=len(seen), provisional=len(retained), held=len(held), sample=len(sample))
    print(json.dumps({**counts,"by_rule":{rule:len(group) for rule,group in grouped.items()}}, ensure_ascii=False))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo", type=Path)
    cli.add_argument("previous", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("frames", nargs="+", type=Path)
    cli.add_argument("--samples-per-rule", type=int, default=14)
    main(cli.parse_args())
