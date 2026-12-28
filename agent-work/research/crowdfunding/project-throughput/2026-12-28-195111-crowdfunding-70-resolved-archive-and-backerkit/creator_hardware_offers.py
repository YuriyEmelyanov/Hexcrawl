"""Resolve specific household and professional products from creator and reward text."""
import re
import unicodedata


def rx(terms):
    return re.compile(r"\b(?:" + terms + r")\b", re.I)


SCOPE = rx(
    r"table[ -]?top|role[ -]?play\w*|ttrpg|rpg|game[ -]?master\w*|"
    r"hexcrawl\w*|hex[ -]?(?:maps?|grids?|tiles?|crawls?|based)|"
    r"cartograph\w*|map[ -]?making|regional maps?|world maps?|wilderness maps?|"
    r"terrain tiles?|dungeons? (?:and|&) dragons|d&d|dnd|pathfinder|"
    r"board[ -]?games?|card[ -]?games?|play[ -]?test|adventure module\w*|"
    r"miniatures?|world[ -]?building|campaign setting|video games?|game dev\w*|"
    r"printable terrain|print.and.play|standalone adventure|"
    r"bonus (?:modules?|games?|adventure)|(?:augmented|virtual) reality|"
    r"relaunch\w*|previous (?:kickstarter|crowdfunding) campaign"
)
DIRECT=rx(r"you (?:will |also |can |shall )?(?:receive|get)|"
          r"you['’]ll (?:receive|get)|we (?:will |shall )?(?:ship|send)|"
          r"(?:get|receive|grab|order) (?:one|two|three|your|our|a|an|the)|"
          r"(?:one|two|three|one\(1\)|two\(2\)|1\s*x|2\s*x)\s+")

FAMILIES=(
    ("household_or_garden_hardware",
     r"lights?|lamps?|lampshades?|bulbs?|bins?|containers?|bottles?|planters?|"
     r"composters?|pitchers?|grinders?|cookers?|pans?|bowls?|trays?|cleaners?",
     r"night[ -]?lights?|nursery lamps?|smart led|led lights?|wake[ -]?up lights?|"
     r"desk lamps?|litter boxes?|drinking bottles?|coffee grinders?|coffee canisters?|"
     r"rice cookers?|bathroom bins?|waste bins?|garbage cans?|trash cans?|"
     r"watering planters?|garden planters?|plant pots?|cycling bottle cages?|"
     r"cooking pans?|water filters?|dog bowls?|kitchen trays?|compost bins?",
     r"lids?|lighting|brightness|sensor|lumens|battery|light levels?|"
     r"refill|holding capacity|stainless steel|capacity|titanium|"
     r"compost worms?|bpa[ -]?free|oven safe|microwav\w*|volume|washable|"
     r"pumping|hinges?|ipx\d|woodwork\w*|ceramic|degrees|heating|insulation"),
    ("personal_care_product",
     r"perfumes?|colognes?|fragrances?|soaps?|balms?|bath salts?|shampoos?|"
     r"lotions?|hairbrush(?:es)?|shavers?|razors?|comb(?:s)?",
     r"natural fragrances?|soap bars?|artisan soap|liquid soap|"
     r"after[ -]?shave balm|beard oils?|beard combs?|body lotions?|"
     r"body scrubs?|bath salts?|solid perfumes?|safety razor|shaving brushes?",
     r"bottl\w*|blends?|ingredients?|refill|essential oils?|"
     r"natural extracts?|scents?|skin|lather|formula|fragrance oils?|"
     r"applicator|stainless steel|bristles?|wooden handles?|packaging"),
    ("non_game_consumer_electronics",
     r"controllers?|gloves?|chargers?|cables?|cameras?|wall plugs?|sensors?|"
     r"webcams?|outlets?|microphones?|adapters?|switches?|timers?|remotes?",
     r"prop controllers?|office phone chargers?|bike computers?|industrial sensors?|"
     r"usb chargers?|solar chargers?|network cameras?|weather cameras?|action cameras?|"
     r"studio microphones?|power adapters?|"
     r"boxing gloves?|workout glove\w*|remote control sockets?|remote shutter",
     r"alumin\w*|usb|volts?|voltage|circuit board|wall socket|power draw|"
     r"cables?|battery|sensors?|humidity|connect\w*|arduino|"
     r"throttle|timers?|sockets?|recording|firmware|lenses?|resolution"),
    ("clothing_with_materials_or_sizing",
     r"shirts?|dresses?|gloves?|trousers?|socks?|shoes?|shorts?|"
     r"leggings?|coats?|jackets?|hoodies?|swimwear|jeans|belts?",
     r"(?:cotton|wool|fleece) (?:shirts?|dresses?|socks?|sweaters?|gloves?)|"
     r"hiking jackets?|rain jackets?|mont\w* cycling shirts?|"
     r"running socks?|winter jackets?|wool undergarments?|"
     r"swimwear|handmade dresses?|school uniforms?|work boots?|"
     r"cross.training shoes?|bespoke jeans|wool coats?|boxing gloves?",
     r"fabric|sizing chart|waist measurement|wool|merino|cotton|"
     r"waterproof|lightweight|breathable|velcro|washable|sewn|knitted|"
     r"cuffs?|drawstrings?|adjustable straps?|laces?|size chart|seams?"),
    ("food_or_prepared_ingredient",
     r"spices?|saffron|hot sauce|coffee|cocoa|beans?|tea|wines?|cider|beer|"
     r"salts?|cheese|chocolate|sauce|cooking oil|cookies|pickles|rice|kombucha|"
     r"ice cream|gelato|marmalade|jell(?:y|ies)|jams?",
     r"hot sauce|afghan saffron|saffron spice|saffron threads?|"
     r"ground coffee|coffee beans?|chocolate bars?|"
     r"cheese wheel\w*|cooking oils?|artisan breads?|fruit jams?|"
     r"craft beer|cold brew|r[oô]ti(?:es)? coffee|pickled vegetables|"
     r"fermented vegetables|bottled kombucha|olive oils?|"
     r"vegan (?:ice cream|cookies)|single origin coffee",
     r"ingredient\w*|sourced|roast\w*|ferment\w*|brewing|certified organic|"
     r"recipe\w*|grams?|ounces?|bottles?|gift jars?|"
     r"packaging|gluten[ -]?free|cocoa percentage|harvest|sourcing|"
     r"production batch|spinach|vanilla|chill[yi]|peppers?|organic")
)
FAMILIES=tuple((name,rx(n),rx(s),rx(d)) for name,n,s,d in FAMILIES)


def normalized(value):
    return " ".join(unicodedata.normalize("NFKC", value or "").split())


def physical_delivery_verdict(row):
    title,pitch,story=map(normalized,(row["title"],row["blurb"],row["story"]))
    rewards=[normalized(x) for x in row["rewards"]]
    intro=" ".join((title,pitch,story[:900]))
    if len(story)<280 or not rewards or SCOPE.search(intro+" "+story+" "+" ".join(rewards)):
        return None
    hits=[]
    for rule,noun,subject,technical in FAMILIES:
        launch_object=subject.search(intro)
        detail=technical.search(story)
        if not (launch_object and detail):
            continue
        direct_nouns={n.group().casefold().rstrip("s") for n in noun.finditer(launch_object.group())}
        if not direct_nouns:
            continue
        for reward in rewards:
            match=next((m for m in noun.finditer(reward) if m.group().casefold().rstrip("s") in direct_nouns),None)
            if match and DIRECT.search(reward[max(0,match.start()-80):match.end()]):
                hits.append((rule,launch_object.group(),detail.group(),match.group()))
                break
    if len(hits)!=1:
        return None
    rule,*terms=hits[0]
    safe={key:value for key,value in row.items() if key not in {"blurb","story","rewards"}}
    return {**safe,"status":"excluded_verified_original_funded_offer",
            "rule":"creator_offer_and_paid_delivery_"+rule,"evidence_terms":terms}
