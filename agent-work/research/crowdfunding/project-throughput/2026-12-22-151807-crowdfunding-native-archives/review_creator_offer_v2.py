"""Use corroborated creator offer phrases for independent campaign exclusions."""
import re

from review_csv import MIXED_BUNDLE
from review_feb2026_native_snapshot import HOLD, RPG


PROTECTED = re.compile(
    r"\b(?:[1-5]e(?:24)?|5\.e\.|d20|DCC|OSRIC|DND|TTRPG|"
    r"Zine Quest|Zine Month|game[- ]?master|DMs?|referee|"
    r"adventures?|playbooks?|hextiles?|regional|overland|wilderness|"
    r"gameplay|game\s+rules|table[- ]?top|board\s*games?|card\s*games?|"
    r"role[- ]?playing|rule[- ]?books?|campaign setting|supplement|"
    r"expansions?|miniatures?|dice|game accessories|force your opponents?|"
    r"juegos? de rol|jeux? de r[oô]le|rollenspiel|gioc[oh]i di ruolo)\b",
    re.I,
)

# Each pattern names a specific funded item or a concrete operation in the original pitch.
ITEMS = [
    ("cinema_original", ("film & video/", "art/video art", "film & video"),
     r"\b(?:fund|finish|release|produce|make|film|create|complet\w*|bring|shoot|finance|producing|shooting|funding|finish(?:ing)?|making)\b[^.!?]{0,40}\b(?:documentary|feature film|short film|animated film|music video|film series|video series|video documentary|cinematic short)\b|\b(?:short|documentary|narrative|cinematic|feature)\s+(?:film|movie)\s+(?:set in|about|that follows|telling|on |by )"),
    ("cinema_execution", ("film & video/", "art/video art", "film & video"),
     r"\b(?:camera crew|film crew|filming expenses|hire (?:the |our )?(?:cast and crew|actors|cinematographer)|camera hire|rent (?:a |the )?(?:cameras?|film equipment)|post[- ]production (?:costs?|crew|budget)|sound (?:mixing|editing) and (?:post[- ]production|color correction)|pay (?:the |our )?(?:crew|cinematographer|actors))\b"),
    ("live_performance", ("theater/", "dance/", "music/events", "art/performance art"),
     r"\b(?:choreograph\w*|stage|perform|premiere|bring|fund|present|take|presenting|performing)\b[^.!?]{0,42}\b(?:at the Fringe|dance performance|dance theatre|dance festival|opera performance|theatre production|theater production|stage production|comedy show|comedy festival|ed(?:inburgh)? fringe|at (?:the |our )?(?:theatre|theater))\b"),
    ("musical_recording", ("music/", "music"),
     r"\b(?:record|recording|producing|produce|press|pressing|release|releasing|mix|mixing|master|mastering|fund|complete|finish|make|support)\b[^.!?]{0,37}\b(?:our|my|a|the|their|original|debut|new|first|second|third|full[- ]length|vinyl|studio|instrumental)\s+(?:[\w-]+\s+){0,3}(?:albums?|EPs?|LPs?|vinyl)\b|\b(?:studio time|recording studio)\s+(?:to record|for recording|costs? for)\b"),
    ("audio_journalism", ("journalism/audio","film & video/radio & podcasts","journalism/podcasts"),
     r"\b(?:launch|create|fund|record|keep|support|make|produce|launching|creating|recording)\b[^.!?]{0,50}\b(?:a |our |my |the |new )?(?:weekly |monthly |daily |independent )?(?:podcast|radio programme|radio program|radio show)\b|\b(?:weekly|daily|monthly|interview[- ]based|independent)\s+podcast\s+(?:on|about|for|exploring|dedicated to|covering|featuring)\b"),
    ("literal_periodical", ("journalism/", "publishing/", "art/", "comics/"),
     r"\b(?:independent|monthly|quarterly|bimonthly|biannual|literary|print|printed|digital|online|illustrated|collectible)\s+(?:print |arts? |literary |fashion |film |zine |music |sports? |cycling |independent )?(?:magazine|periodical|journal|newsletter)\s+(?:for|about|dedicated to|on|showcasing|covering|celebrating|interviewing|featuring|published by|profiling)\b"),
    ("printed_creator_publication", ("publishing/", "comics/", "comics", "art/art books", "photography/"),
     r"\b(?:[0-9]+[- ]pages? of|issue \d+ of|volume \d+ of)\s+(?:my |our |the |original )?(?:comics?|cartoons|illustrations|drawings|short fiction|poetry|literary essays|photographs)\b|\b(?:print|printing|publish|publishing|self[- ]?publish|self[- ]?publishing|write|writing)\b[^.!?]{0,34}\b(?:[\w-]+\s+){0,2}(?:poetry collection|short fiction collection|comic anthology|comic books?|children.s picture books?|historical memoir|cookbook|graphic novel|photo books?)\b"),
    ("actual_meal_or_venue", ("food/", "food"),
     r"\b(?:restaurant|bakery|food truck|cafe|caf[ée]|bistro|juice bar|coffee shop|taproom|canteen|food stall)\s+(?:in|on|serving|bringing|opening|to open|that serves|located in|based in|will serve|specializ\w* in)\b|\b(?:open|build|launch|fund|grow|expand|renovate)\b[^.!?]{0,34}\b(?:restaurant|bakery|food truck|juice bar|coffee shop|taproom|deli|cake shop|ice cream (?:shop|parlor))\b|\b(?:roasted|ground|single.origin|fair.trade|organic|fermented)\s+(?:coffee beans|cocoa beans|hot sauce|sourdough|kombucha|olive oil)\b"),
    ("specific_home_product", ("design/", "crafts/", "fashion/", "technology/hardware"),
     r"\b(?:handmade|hand[- ]crafted|recycled|reusable|organic|natural|sustainable|biodegradable|leak[- ]?proof|insulated|foldable|ergonomic|self[- ]cleaning|solar.powered)\s+(?:[\w-]+\s+){0,2}(?:water bottles?|coffee mugs?|tote bags?|travel mugs?|shopping bags?|bath towels?|bed sheets?|storage bins?|food containers?|pet beds?|laptop stands?|standing desks?|work benches?|office chairs?|water filters?|solar (?:panels?|lights?)|desk lamps?|coffee grinders?|cutting boards?|kitchen knives|yoga (?:mats?|clothing)|bicycle racks?|bike racks?|camping chairs?)\b"),
    ("named_physical_build", ("design/", "technology/", "crafts/", "fashion/"),
     r"\b(?:USB[- ]?C|Bluetooth|stainless steel|solid brass|carbon fiber|weatherproof|IPX[0-9]|GPS|leather|cotton|wool|silicone|linen|bamboo)\b[^.!?]{0,35}\b(?:dock(?:ing station)?|bike lock|charg(?:er|ing pad)|power bank|sunglasses|skin[- ]care kit|jacket|rucksack|wallet|fountain pen|earphones?|headphones?|headsets?|wireless speaker|bike light|reusable cup|clothes dryer|laundry rack|pet collar|luggage tag)\b"),
    ("real_world_software", ("technology/", "design/interactive design", "journalism/web"),
     r"\b(?:app|platform|site|website|software|browser extension|plugin|tool)\s+(?:to|for|that (?:lets you|allows you to|helps you))\s+(?:manage invoices|manage expenses|track expenses|track calories|track parcels|track deliveries|book appointments|book hotels?|book flights?|send invoices|schedule appointments|translate documents|edit photos|edit videos|manage social media|monitor energy|monitor nutrition|share photos|share recipes|split bills|manage cash flow|process payments|find parking|plan meals|analy[sz]e financial data|convert video|manage shipping|create subtitles|design websites|edit audio)\b"),
    ("non_english_media", ("publishing/", "film & video/", "comics/", "journalism/"),
     r"\b(?:documentaire (?:autour|sur|consacr[eé])|film documentaire|court.métrage|long.métrage|bande dessinée (?:de|sur|consacr[eé])|livre de (?:recettes|cuisine|poésie)|documental (?:sobre|que)|cortometraje (?:de|sobre|que)|largometraje (?:de|sobre|que)|libro de (?:recetas|cocina|poesía)|documentario (?:sulla|sullo|sulle|sugli)|cortometraggio (?:di|sul|sulla)|libro di (?:cucina|poesie)|Gedichtband|Dokumentarfilm über|Kurzfilm über|Kurzfilm über die|Kochbuch mit)\b"),
]

PATTERNS = [(name, prefixes, re.compile(pattern, re.I))
            for name, prefixes, pattern in ITEMS]


def rule(title, pitch, category):
    """Return a positive-purpose exclusion with the original textual evidence."""
    if len(pitch) < 33 or len(pitch.split()) < 6:
        return None, None
    combined = title + " " + pitch
    if any(guard.search(combined) for guard in (HOLD, RPG, PROTECTED, MIXED_BUNDLE)):
        return None, None
    for label, prefixes, pattern in PATTERNS:
        if category.startswith(prefixes) and (match := pattern.search(pitch)):
            return "E:creator_funds_" + label, match.group()
    return None, None
