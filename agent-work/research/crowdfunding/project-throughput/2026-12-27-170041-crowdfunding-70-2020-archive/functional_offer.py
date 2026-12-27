"""Classify source-identified archives by a concrete funded artifact and supported use."""
import argparse
from collections import Counter, defaultdict
from html import unescape
import json
from pathlib import Path
import random
import re
import unicodedata

from funded_activities import LEXICAL_HOLD
from concrete_deliverables import PROTECTED

TERMS = (
    ("personal_clothing", (
        r"hoodies?|raincoats?|parkas?|swimsuits?|bikini[s]?|sweaters?|cardigans?|"
        r"(?:athletic|running|minimalist|trail|cycling|leather|barefoot) shoes?|"
        r"boots?|socks?|trousers?|leggings|joggers|sweatpants|swimwear|"
        r"jackets?|vests?|sweatshirts?|tank tops?|t.shirts?|scarves|scarfs?|"
        r"shorts|boxer briefs|pants|beanies|gloves|bras?|dresses|sunglasses",
        r"wear\w*|fit(?:s|ted|ting)?|fabric|cotton|wool|fleece|leather|"
        r"merino|linen|bamboo|denim|sewn|knitted|embroider\w*|"
        r"footwear|breathable|waterproof|insulat\w*|driest|stay dry|keep you warm|"
        r"removable (?:sleeve|hood|liner)|stretch fabric|zipper pockets?"
    )),
    ("carry_or_adornment", (
        r"wallets?|purses?|handbags?|luggage|laptop bags?|camera bags?|"
        r"tote bags?|messenger bags?|daypacks?|backpacks?|sports bags?|duffel bags?|"
        r"wristwatches?|skeleton watches?|chronographs?|necklaces?|bracelets?|"
        r"earrings|pendants?|(?:mechanical|automatic|quartz|digital|diving) watches",
        r"leather|zippers?|organize|waterproof|compartments?|"
        r"card slots?|titanium|stainless steel|silver|gold.plated|"
        r"horolog\w*|straps?|jewell?ery|settings?|beads?|gemstones?|"
        r"strap|buckle|watch movement|watch dial"
    )),
    ("stationary_household", (
        r"bedsheets?|bed sheets?|comforters?|mattresses?|duvets?|blankets?|pillowcases?|"
        r"diffusers?|bean bags?|coat racks?|bookshelves|pet beds?|scratching posts?|"
        r"curtains|door hinges|door locks|doorknobs|toilet seats?|"
        r"storage benches|laundry hampers?|closet organizers?|plant pots?|planters?|"
        r"board shelves|standing desks?|nightstands?|beds|couches|sofas",
        r"sleep|sleeper|bedding|foam|mattress|spring|soil|plants?|bedding|"
        r"water reservoirs?|drainage|herbs?|garden|drawers?|furniture|"
        r"cleaning|clothes|laundry|cushions?|home|walls?|wood|"
        r"organic cotton|biodegrad\w*|curtain fabric"
    )),
    ("electronics_mount", (
        r"(?:smartphone|iphone|ipad|tablet|camera|car phone|laptop|"
        r"mobile phone|desk phone|action camera|microphone) "
        r"(?:mounts?|stands?|clips?|docks?|holders?|grips?|cases?|chargers?|clamps?)|"
        r"iphone docks?|power banks?|portable chargers?|charging docks?|"
        r"usb.c hubs?|charging cables?|charging stations?",
        r"rotat\w*|turn\w*|dock\w*|clip\w*|charg\w*|plug\w*|battery|"
        r"silicone|protect\w*|smartphone|tablet|ipad|iphone|"
        r"angle|one.hand|holder|hands.free|magnetic|stability|ports?|laptop"
    )),
    ("kitchenware", (
        r"frying pans?|coffee drippers?|moka pots?|coffee mugs?|"
        r"brewing kettles?|tea infusers?|vacuum flasks?|coffee tumblers?|"
        r"skillets?|spatulas?|knife blocks?|kitchen scissors|kitchen scales?|"
        r"cookware|sauce pans?|dinnerware|food storage bags?|soap dispensers?|"
        r"reusable straws?|lunchboxes|lunch boxes|bottle openers?|corkscrews?|"
        r"blenders?|ice trays?|wine racks?|bread knives|cheese knives|"
        r"vegetable peelers?|pizza stones?|tea kettles?|food containers?",
        r"food|cook\w*|kitchen|dishwasher|reuse|ceramic|"
        r"bamboo|stainless|slic\w*|pour\w*|grind\w*|"
        r"drink\w*|coffee|brewing|infus\w*|bake\w*|"
        r"tomato\w*|meat|fruits?|vegetables?|bottled"
    )),
    ("food_preparation_business", (
        r"ramen|coffee roaster(?:y|ies)|gelato shop|coffee stand|"
        r"coffee cart|restaurant|food truck|cupcakery|bakery|"
        r"barbecue sauce|condiments?|granola|trail mix|craft beer|"
        r"whey protein cereal|cookies|doughnuts|pizza oven|sandwich shop|"
        r"vegan food|organic honey|protein bars?|kombucha|hot sauce|sourdough",
        r"(?:cook|bak|brew|roast|ferment|eat|open|tast|bottl|serv|prepar|"
        r"flavor|flavour|flavoured|flavored|cater|deliver|ingredients|"
        r"cuisine|orders|packing|kitchen|bean|café|cafe|chef|"
        r"family recipe)\w*"
    )),
    ("outdoor_transport_care", (
        r"bike horns?|bicycle horns?|bicycle locks?|bike locks?|"
        r"bike lights?|cycling lights?|bicycle racks?|cycle racks?|"
        r"skateboards?|longboards?|inline skates|roller skates|"
        r"fishing rods?|fishing reels?|camping chairs?|camping tents?|"
        r"hiking poles?|trekking poles?|ski goggles?|bike pumps?|"
        r"dog leashes|dog collars|pet carriers?|"
        r"canine harnesses|cat carriers?|cat trees|"
        r"(?:electric|folding|mountain|commuter) b[ie]cycles?|"
        r"(?:electric|folding|mountain|commuter) bikes?",
        r"rides?|riders?|campers?|hiking|camping|train|exercise|traffic|safety|"
        r"collapsible|lightweight|waterproof|hands.free|leash|wheels?|"
        r"carabiner|adjustable|dogs?|cats?|pets?|skiing|snow|battery|"
        r"trails?|brak\w+|tackle|reel|aparts?"
    )),
    ("pressing_or_stage", (
        r"piano recital|choir performance|classical concerts?|music festivals?|"
        r"string quartet|chamber choir|oratorio|chorale|musical theatre|"
        r"soundtrack albums?|folk albums?|rap albums?|original concert film|"
        r"documentary episodes?|animated pilots?|animated shorts?|"
        r"theatrical debut|dance performance|dramatic reading|stand.up comedy special",
        r"play(s|ing)? \w+ (?:on stage|at the theatre)|album|recital|"
        r"conduct\w+|rehears\w*|music\w*|pian\w+|strings?|"
        r"instrument\w*|concert\w*|live performance|"
        r"animat\w+|film\w*|footage|audience|producer|director|studio"
    )),
    ("print_and_display", (
        r"yearbooks?|wall calendars?|recipe books?|poetry chapbooks?|poetry books?|"
        r"calligraphy books?|photobooks?|photography books?|"
        r"coloring books?|colouring books?|bookmarks?|nursery prints?|"
        r"documentary photography|archival photographs?|hourly planners?|desk planners?|"
        r"parenting books?|travel journals?|pocket notebooks?",
        r"(?:read|poems?|poetry|author|print|publishing|paper|binding|stitch|"
        r"edition|volumes?|cook|recipes?|writers?|readers?|ages?|"
        r"portraits?|photograph|illustrat|pencil|adult|children|handwritten|pages?)\w*"
    )),
)
ACTIONS = (
    ("workflow_software",
     r"software|platform|app\b|browser extension|website|dashboard|online service|internet service",
     r"(?:automate|schedule|monitor|manage|organize|track|store|scan|reserve|book|check|share|teach|"
     r"learn|accept|process|compare|send|compress|edit|notify|connect|find|buy|sell)\w*\s+"
     r"(?:(?:our|their|your|all|any|the|unlimited|from|for|a|an|team|domestic|online|digital|live|personal)\s+){0,4}"
     r"(?:flights?|restaurant reservations?|tax forms?|taxes|excel sheets?|pet appointments?|"
     r"visas|job applicants?|food orders?|food waste|utility bills?|household income|"
     r"temperature of|power consumption|medical records|health records|business expenses|"
     r"product inventories|invoices?|payment receipts?|car insurance|financial transactions|"
     r"hotel (?:rooms?|reservations?)|fitness routines?|daily workouts?|water usage|"
     r"carbon emissions?|parking (?:spots?|spaces?)|job applications?|"
     r"podcast (?:episodes?|subscribers?)|rental properties|real estate listings|"
     r"stock prices|customer (?:orders?|payments?)|local (?:farmers|restaurants)|"
     r"guitar chords?|guitar lessons|foreign languages|spelling and grammar|"
     r"grocery (?:lists?|orders?)|diet plans?|dental appointments?|"
     r"(?:student|employee) attendance|electricity (?:use|costs)|birthdays|"
     r"files between computers|shipments|truck deliveries|garden irrigation)",
     r"interactive story|platformer|app game|video game|computer game|mobile game|role.play"),
    ("named_non_game_event",
     r"concert|festival|symposium|fashion show|ballet|live orchestra|book fair|photo exhibition|food fair",
     r"(?:live (?:orchestra|dance performance|musicians?)|student orchestras?|"
     r"professional dancers?|local jazz|food vendors|"
     r"fashion models|dance residency|film screenings?|"
     r"photojournalists?|set design|release concert|"
     r"venue rental|hire the musicians|theatre stage|"
     r"ticket sales|rehearsal space|custom runway)",
     r"comic convention|fan convention|game convention|gaming festival|gaming con|larp"),
    ("real_world_service",
     r"project|fundraiser|fundraising|help|support|open|start|renovation|build|create",
     r"equipment for local schools|storm damage repairs|solar panels for the school|"
     r"equipment for our shelter|wheelchair access to|school meals for|"
     r"veterinary bills for|educational supplies for|refurbish a school|"
     r"open a vegan cafe|open a bakery|renovate our restaurant|"
     r"renovate the village school|pay for medical bills|"
     r"children's hospital equipment|toys for refugee children|"
     r"medical treatment for a|publishing and shipping costs for the cookbook",
     r"campaign setting|fictional location|story campaign|escape room|themed game"),
)
UNSURE = re.compile(
    r"(?i)\b(?:game[ -]+[a-z]+|gaming|gamer[s]?|miniatur\w+|landscape"
    r" simulator|simulation of|gamified|multiplayer|cooperative play|card deck|"
    r"gameplay|campaign setting|boardgame|player character|cosplay|"
    r"reimagined as|licensed from|based on a game|interactive experience|"
    r"mixed.media experience|language games|subscription box|treasure hunt|"
    r"toy figures|model kits|mystery box|3d files|\.stl|digital assets)\b"
)
SENSITIVE_CATEGORY = re.compile(r"(?i)tabletop|playing cards|board games|live games|gaming hardware")
OFFER = re.compile(
    r"(?i)\b(?:make|made|mak(?:ing|es)|build|buil(?:t|ding)|manufac\w*|"
    r"produc\w*|launch\w*|open\w*|creat\w*|provid(?:es|e|ing)|"
    r"(?:now|pre.order) available|offer\w*|made from|develop\w*|"
    r"designed (?:to|for|by|in)|with|featur\w*|you can|lets you|"
    r"hand.?(?:knit\w*|sewn|craft\w*|paint\w*|made)|"
    r"deliver\w*|print\w*|"
    r"first (?:ever|edition|release)|for (?:the|your|people|children|every|all|use)|"
    r"help (?:fund|support|deliver|us)|we (?:are|make|plan)|"
    r"our new|my new|bringing|funding|funded)\b"
)

def term(pattern):
    return re.compile(r"\b(?:" + pattern + r")\b", re.I)

RULES = [(name, term(p), term(use)) for name, (p, use) in TERMS]
ACTION_RULES = [(name, term(p), term(a), term(no)) for name, p, a, no in ACTIONS]


def normalized(value):
    return " ".join(unicodedata.normalize("NFKC", unescape(value or "")).replace("’", "'").split())


def classify(row):
    title, pitch = (normalized(row.get(k)) for k in ("title", "pitch"))
    category = " ".join(row.get(k, "") or "" for k in ("category", "subcategory"))
    if not row.get("launch_utc") or not row.get("canonical_url") or not title:
        return
    if len(pitch) < 70 or len(pitch.split()) < 11 or SENSITIVE_CATEGORY.search(category):
        return
    variations = list(map(normalized, row.get("alternate_offer_texts", [])))
    all_text = " ".join([title, pitch, *variations, normalized(row.get("profile_blurb"))])
    guard = PROTECTED.search(all_text) or LEXICAL_HOLD.search(all_text) or UNSURE.search(all_text)
    for label, item, use in RULES:
        main = item.search(title)
        repeat = item.search(pitch)
        if not (main and repeat):
            continue
        compatible = main.group().casefold().rstrip("s") == repeat.group().casefold().rstrip("s")
        specifics = pitch[:repeat.start()] + " " + pitch[repeat.end():]
        purpose = use.search(specifics)
        if not (compatible and purpose and OFFER.search(pitch)):
            continue
        return output(row, label, repeat.group(), purpose.group(), guard)
    for label, item, predicate, disqualifier in ACTION_RULES:
        noun = item.search(title) or item.search(pitch)
        criterion = predicate.search(pitch)
        if noun and criterion and not disqualifier.search(all_text):
            return output(row, label, noun.group(), criterion.group(), guard)


def output(row, rule, artifact, witness, guard):
    return dict(row, status="hold_possible_mixed_or_target_scope" if guard else "excluded_explicit_non_target_offer",
                artifact=artifact, action_or_feature=witness, rule=rule,
                hold_signal=(guard.group() if guard else None))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("inputs", nargs="+", type=Path)
    args = parser.parse_args()
    groups, counts = defaultdict(list), Counter()
    seen = set()
    with (args.output / "functional-candidates.ndjson").open("w") as w, (
        args.output / "functional-scope-holds.ndjson"
    ).open("w") as h:
        for path in args.inputs:
            for row in map(json.loads, path.open()):
                counts[path.name] += 1
                native = row["native_id"]
                if native in seen:
                    continue
                new = classify(row)
                if new is None:
                    continue
                if new["hold_signal"]:
                    print(json.dumps(new, ensure_ascii=False), file=h)
                    continue
                seen.add(native)
                new["archive_frame"] = path.name
                print(json.dumps(new, ensure_ascii=False), file=w)
                groups[new["rule"]].append(new)
    rng = random.Random(16874)
    audit = {name: {"count":len(rows),"sample":rng.sample(rows,min(len(rows),32))}
             for name,rows in groups.items()}
    (args.output/"function-audit.json").write_text(json.dumps(
        {"input_counts":counts,"groups":audit},ensure_ascii=False,indent=2)+"\n")

if __name__ == "__main__":
    main()
