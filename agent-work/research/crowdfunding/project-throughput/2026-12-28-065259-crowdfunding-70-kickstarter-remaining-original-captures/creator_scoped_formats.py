"""Resolve a creator's stated production scope using independent details from the same capture."""
import re
import unicodedata


def words(pattern):
    return re.compile(r"\b(?:" + pattern + r")\b", re.I)


def clean(text):
    return " ".join(unicodedata.normalize("NFKC", text or "").split())


def excerpt(match):
    return match.string[max(0, match.start() - 13):match.end() + 17]


# Keep any campaign with an explicit competing RPG, map, or interactive offer open.
PENDING = words(
    r"table[ -]?top|ttrpg|rpg|rpgs|juegos? de rol|jeu de r[oô]le|rollenspiel|"
    r"role[ -]?play\w*|dungeons? and dragons|d&d|dnd|pathfinder|"
    r"sourcebook|game master|dungeon master|hexcrawl\w*|hex[ -]?(?:crawl\w*|maps?|tiles?|grids?)|"
    r"map[ -]?making|map[ -]?editor|map generation|cartograph\w*|"
    r"regional maps?|world maps?|exploration maps?|encounter tables?|campaign settings?|"
    r"interactive (?:game|story|comic|film|book|map)|game ?books?|choose your own adventure|"
    r"board[ -]?games?|card[ -]?games?|dice games?|miniatures?|"
    r"prints? and play|printable game|adventure module|play[ -]?test|"
    r"new game system|tactical maps?|terrain (?:tiles?|sets?)|rulebooks?"
)
MIXED = words(
    r"(?:also|additionally) (?:making|developing|building|funding|creating|launching|publishing) "
    r"(?:a|an|the|our) (?:companion |video |new )?game|"
    r"(?:film|book|novel|comic|album) (?:and|plus) (?:a|an|the|our) (?:companion |new )?game"
)
CONTEXT = words(r"inspired by|in the style of|based on a game|such as|for example|previous project")
OTHER_WORK = words(
    r"(?:(?:our|my|the) (?:first|previous|last|earlier) campaign|previously funded|"
    r"was originally funded|already funded|previous kickstarter|other projects?)")
PLEDGE = words(
    r"back(?:er|ers|ing|\s+this project)\w*|kickstarter|pledge\w*|"
    r"our (?:funding|budget)|funding goal|fundrais\w*|covered by this campaign")
DIRECT_COMMISSION = words(
    r"(?:(?:help(?: us| me)?|funds will|trying to|want to|intend to|"
    r"looking to|with your support we will|campaign will|project is to|kickstarter is to)\s+)"
    r"(?:help (?:cover|pay for)|complete|finish|release|print|publish|produce|record|shoot|film|"
    r"develop|build|manufacture|open|renovate|make|bring)\s+"
    r"(?:(?:the|a|an|our|my|this)\s+)?")
ACTION = words(r"fund\w*|mak\w*|creat\w*|produc\w*|finish\w*|publish\w*|print\w*|"
               r"manufactur\w*|shoot\w*|releas\w*|record\w*|launch\w*|build\w*|"
               r"open\w*|renovat\w*|bring\w*|rais\w*|complete\w*|support\w*|deliver\w*")
SPECS = {
    "screen_film_production": (
        r"short (?:film|documentary)|feature[ -]length (?:film|documentary)|feature film|"
        r"documentary (?:film|series|short|about|following)|animated (?:short|feature|film)|"
        r"(?:independent|narrative|student) film|comedy web series|film documentary",
        r"post[ -]production|principal photography|film crew|director of photography|"
        r"production crew|cinematograph\w*|film editors?|film shoot|shooting schedule|"
        r"filming (?:our|the|in|begins?|at|locations?)|camera equipment|shooting locations?",
        r"film festivals?|screenings?|DVD|Blu[ -]ray|movie theatre|"
        r"casting directors?|screenplay|movie tickets?|video on demand|release the film|film distribution|"
        r"sound mixing|color grading|location permits|production insurance|premiere|festival submissions?"
    ),
    "linear_reading_publication": (
        r"graphic novel|comic books?|comic series|illustrated (?:novel|memoir|book)|"
        r"children.s (?:picture )?books?|picture book|poetry (?:book|collection)|"
        r"historical novel|debut novel|science[ -]fiction (?:novel|anthology)|"
        r"fantasy novel|horror novel|writing a novel|my (?:first |new )?(?:book|novel|memoir)|"
        r"cookbook|anthology of|fiction anthology|young adult novel|(?:YA|YA fiction|YA science fiction) anthology",
        r"print (?:the|my|a|an|our) (?:book|comic|novel|anthology)|printing costs?|"
        r"print run|copy[ -]editing|book layout|manuscript|bookbinding|self[ -]publish\w*|"
        r"illustrat(?:or|ed pages?|ions of|ing the book)|offset printing|book formatting",
        r"pages?\b(?= (?:long|in length|of |per ))|\d+[ -]page|\d+ pages|signed cop(?:y|ies)|"
        r"paperbacks?|hardcovers?|hardbacks?|epub|kindle edition|ISBN|book distribution|"
        r"printed cop(?:y|ies)|book launch|bookstores?|digital (?:issue|chapter|edition)|e[ -]?books?"
    ),
    "audio_album_production": (
        r"studio album|full[ -]length (?:album|record)|debut (?:album|EP)|recording (?:our|my|a|an) (?:new |first )?(?:album|EP)|"
        r"(?:our|my) (?:new|first|second|third|next|fourth) (?:album|record|EP)|"
        r"new music album|recording an EP|music recording|live album",
        r"recording studio|studio time|studio recording|recording sessions?|"
        r"recording costs?|audio engineering|audio engineer|studio engineer|recording engineer|"
        r"mixing and mastering|mix\w* (?:the|our|my) (?:tracks|songs|album)",
        r"vinyl pressing|vinyl records?|compact discs?|CDs?|album artwork|album cover|"
        r"track ?list|digital download|album packaging|album release|(?:digital|signed) (?:album|record|CD)|"
        r"music distribution|mastering"
    ),
    "wearable_with_clothing_specifications": (
        r"(?:cotton|wool|fleece|waterproof|vegan|full.grain leather) (?:shirts?|dresses?|socks?|shoes?|boots?|bags?|jackets?|gloves?|coats?|hoodies?)|"
        r"(?:running|hiking|cycling|streetwear|nursing|workout|weightlifting|sports) (?:boots?|gloves?|leggings?|tops?|shoes?|socks?|shirts?|jackets?|shorts?)|"
        r"bespoke jeans|bamboo socks|compression socks|swimwear collection|designer footwear|vegan sneakers?|merino socks",
        r"merino|fabric weight|woven|cotton|bamboo fiber|polyester|breathable|waterproof membrane|"
        r"stitching|elastic strap|lining|locally sourced leather|recycled fabric|rubber sole|reinforced seams?",
        r"size charts?|(?:your|choose|select) (?:preferred |own )?size|waist measurement|"
        r"production samples?|wear testing|garment factory|sewing machines?|"
        r"garment sizes?|apparel production|shipping (?:costs?|included)|garment manufacturing|"
        r"(?:men.s|women.s|unisex) sizes?"
    ),
    "food_production_or_prepared_food": (
        r"coffee beans?|coffee shop|coffee roaster|craft brewery|microbrewery|"
        r"(?:artisan|vegan|organic|small.batch|handcrafted|gluten.free) (?:cheese|bread|cookies|chocolates?|"
        r"bakery|tortillas|ice cream|gelato|kombucha|beer|hot sauce)|"
        r"(?:our|my) (?:new |first |own )?(?:bakery|hot sauce|cafe|restaurant|food truck|cider|coffee blend)|"
        r"bottl\w* (?:our |a )?(?:kombucha|hot sauce)|bread bakery|food truck specializing",
        r"ingredients|cold brew|hot peppers?|recipes?|beans from|baking|small batches|roasting|beef|"
        r"cocoa percentage|brew(?:ing|ery) equipment|ferment\w*|flour|spices?|pastries",
        r"food truck|retail stores?|farmers. markets?|food packaging|catering|"
        r"order (?:a |the )?(?:box|bag|bottle|jar)|"
        r"(?:bag|bottle|jar|box) of|bottling equipment|commercial kitchen|commercial ovens?|"
        r"food safety|seasonal menu|wholesale|serving customers|local customers|"
        r"restaurant opening|health department|food inspection"
    ),
    "public_performance_or_exhibition": (
        r"dance performances?|theatre productions?|theater productions?|puppet shows?|"
        r"stage productions?|(?:stage|one.act|one.woman|one.man|two.act) plays?|"
        r"solo exhibition|art exhibition|photography exhibition|museum exhibition|gallery show|"
        r"(?:touring|dance|london|fringe) festival|live concert|opera productions?|"
        r"produce (?:a|an|our) musical|theatre festival|theater festival",
        r"rehears\w*|audition\w*|theatre venue|theater venue|performing arts center|"
        r"gallery space|lighting design|stage lighting|set design|costume design|"
        r"curat\w*|audience members?|touring schedule|hanging the (?:works|exhibition)",
        r"opening night|final performances?|ticket holders?|ticket sales|"
        r"(?:theatre|theater|concert|venue|admission) tickets?|"
        r"visitors?|gallery admission|exhibition opening|public exhibition|"
        r"gallery walls?|festival audience|box office|public performance|perform live|show dates"
    ),
    "household_or_professional_hardware": (
        r"usb (?:chargers?|power banks?|cables?|adapters?|hubs?)|"
        r"(?:wooden|portable|adjustable|folding|standing) (?:desks?|stools?|workbenches?|chairs?)|"
        r"(?:solar|led|bedside) (?:lamps?|lanterns?|night lights?)|"
        r"coffee (?:grinders?|drippers?|brewers?)|cookware set|stainless steel (?:bottles?|pans?|knives)|"
        r"cutting boards?|portable blenders?|pizza ovens?|wall sockets?|portable solar panels?|"
        r"(?:weather|security|video|digital) cameras?|(?:dslr|camera) (?:mounts?|gimbals?|sliders?|rigs?)|"
        r"smart (?:water detectors?|smoke detectors?|thermostats?|door locks?|alarms?)|"
        r"bicycle (?:racks?|helmets?|lights?|pedals?)|phone (?:cases?|docks?|chargers?|mounts?)|"
        r"wireless (?:speakers?|headphones?|earbuds?)|raspberry pi (?:cases?|enclosures?)",
        r"stainless steel|solid wood|alumin\w*|polycarbonate|batter\w*|volt\w*|circuit board|"
        r"plastic molding|mould\w*|rubber seal|firmware|capacity|charger|charging|"
        r"\d+(?:\.\d+)? (?:cm|mm|watt\w*|amp\w*|volts?|inch\w*)|threaded|sensor|titanium",
        r"manufactur\w*|prototype|production run|factory|assembly|patent|"
        r"shipping costs?|ships with|will ship|retail price|built with|quality control|packaging"
    ),
    "digital_game_core_on_named_platform": (
        r"(?:computer|video|pc|console) games?|metroidvania|"
        r"(?:2d|3d) (?:platformers?|shooters?|video games?|puzzle games?)|"
        r"(?:puzzle|action|adventure) platformers?|visual novel|"
        r"(?:roguelike|roguelite) video game|point.and.click (?:adventure|game)",
        r"steam|gog|windows pc|macos|xbox|playstation|nintendo switch|"
        r"gamejolt|windows and mac|app store|google play",
        r"gameplay demo|pixel art|sprite animations?|in.game|engine|"
        r"gamepad|mouse and keyboard|controller support|save slots?|"
        r"pc build|console ports?|steam key|playable demo|alpha build"
    )
}
FORMATS = {name: tuple(words(pattern) for pattern in patterns) for name, patterns in SPECS.items()}
DIRECT_FORMATS = {
    "film": words(r"(?:(?:first|second|new|independent|student|low[ -]budget|full[ -]length|feature[ -]length) )?"
                  r"(?:short film|feature film|documentary film|documentary|animated short|film|comedy web series)"),
    "book": words(r"(?:(?:new|first|second|third|latest|next|debut) )?"
                  r"(?:novel|novella|graphic novel|volume of poetry|book of poems|book of short stories|"
                  r"book of photographs|comic book|memoir|cookbook|children.s (?:picture )?book|poetry collection)"),
    "recorded_music": words(r"(?:(?:first|second|third|next|debut|new|full[ -]length|studio|live) ){0,2}"
                            r"(?:EP|album|music album)"),
    "live_performance": words(r"(?:(?:our|new|first|upcoming|original) )?"
                              r"(?:stage musical|theatre production|theatrical production|dance performance|puppet show)"),
}
EXACT_WITNESS = {
    "film": words(r"film festival|shooting|post[ -]production|film crew|"
                  r"cinematograph\w*|screenplay|director|filming|editing|"
                  r"film equipment|cast and crew|location fees|production costs?|camera"),
    "book": words(r"printing|manuscript|printed|publish\w*|paperback|hardcover|ebook|"
                  r"bookstores?|distribution|illustrat\w*|editing|print costs?|chapters?"),
    "recorded_music": words(r"recording|studio|studio time|mastering|audio mix\w*|vinyl|"
                            r"tracks?|cd release|musicians?|music production"),
    "live_performance": words(r"venue|cast and crew|rehears\w*|stage lighting|tickets?|audience|"
                              r"set design|costum\w*|production costs?|theatre|theater"),
}


def direct_commission(head, story):
    results = {}
    source = " ".join((head, story))
    for commission in DIRECT_COMMISSION.finditer(source):
        lead = source[max(0, commission.start() - 36):commission.start()]
        if CONTEXT.search(lead) or OTHER_WORK.search(lead):
            continue
        matching = [(kind, fmt.match(source, commission.end())) for kind, fmt in DIRECT_FORMATS.items()]
        for kind, offer in matching:
            if not offer:
                continue
            statement = source[commission.start():offer.end()]
            detail = EXACT_WITNESS[kind].search(story)
            origin = PLEDGE.search(story)
            if detail and origin:
                results[kind] = [statement, excerpt(detail), excerpt(origin)]
    if len(results) != 1:
        return None
    category, witnesses = next(iter(results.items()))
    return dict(rule="creator_explicit_funded_production_" + category, evidence_terms=witnesses)


def capture_verdict(row):
    title, pitch, story = (clean(row[field]) for field in ("title", "blurb", "story"))
    if not title or len(story) < 280:
        return None
    rewards = " ".join(map(clean, row["rewards"]))
    body = " ".join((title, pitch, story, rewards))
    if PENDING.search(body) or MIXED.search(body):
        return None
    head = " ".join((title, pitch))
    if verdict := direct_commission(head, story):
        return verdict
    first = story[:780]
    matches = {}
    for kind, (format_term, process_term, delivery_term) in FORMATS.items():
        opening = format_term.search(head)
        if opening is None:
            opening = format_term.search(story[:260])
        if opening is None or CONTEXT.search(opening.string[max(0, opening.start() - 36):opening.start()]):
            continue
        process = process_term.search(story)
        delivery = delivery_term.search(rewards) or next(
            (match for match in delivery_term.finditer(story)
             if not process or match.group().casefold() != process.group().casefold()), None)
        if not (process and delivery):
            continue
        if not any(map(ACTION.search, (head, first, story[:1800]))):
            continue
        if kind == "household_or_professional_hardware" and format_term.search(head) is None:
            continue
        if delivery.group().casefold() == process.group().casefold():
            continue
        matches[kind] = [excerpt(opening), excerpt(process), excerpt(delivery)]
    if len(matches) != 1:
        return None
    kind, evidence = next(iter(matches.items()))
    return dict(rule="creator_production_and_output_" + kind, evidence_terms=evidence)
