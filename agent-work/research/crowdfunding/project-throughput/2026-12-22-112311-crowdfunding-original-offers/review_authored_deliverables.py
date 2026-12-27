"""Recognize complete creator statements about a specifically funded deliverable."""
import re
from review_csv import MIXED_BUNDLE
from review_direct_creator_formats import clean

def rx(x):
    return re.compile(x, re.I)

TABLETOP = rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|"
              r"rpgs?|ttrpgs?|role[ -]?play\w*|table[ -]top|sandbox|cartograph\w*|"
              r"wargam\w*|world[ -]build\w*|solitaire adventure|"
              r"gm screen|dungeon master|npc|dice|miniatures?|"
              r"osr|pathfinder|traveller rpg|dungeons? (?:&|and) dragons?|d\s*&\s*d|"
              r"maps?|mapping|mapmaking|map[ -]?generat\w*|campaign setting|"
              r"terrain tiles?|roll20|foundry vtt|virtual table[ -]top|"
              r"campaign guide|splatbook|sourcebook|gamebook|choose your own adventure|"
              r"print[ -](?:and[ -]|to[ -])play|legacy game|game system|"
              r"based on (?:the|my|our) (?:book|game)|and more than a game|"
              r"this game and|alongside (?:a|our) game|board[ -]?game adaptation)\b")

RULES = (
    ("creator_prose_framing", "publishing/|comics/|art/|journalism/|technology/",
     rx(r"\b(?:my|our|the author[’']s|his|her) (?:very )?(?:first |second |third |debut |"
        r"new |upcoming |original |latest |next |self[ -]published )?(?:"
        r"(?:fiction|romance|mystery|fantasy|literary|science fiction|sci[ -]fi|historical|"
        r"children[’']s|crime|detective|thriller|young adult|ya) (?:novel|book)|novel|memoir|"
        r"autobiography|poetry (?:book|collection)|collection of (?:poems|essays|short stories)|"
        r"non[ -]?fiction book|short story collection)\b|\b(?:a|an|the) (?:book|memoir|"
        r"collection of essays) (?:about|on) (?:my |our |the )?(?:"
        r"childhood|life as a|life with|family history|parenting|local history|"
        r"religion|education|surviving cancer|mental health|self[ -]help|business management|"
        r"the author|genealogy|gardening|knitting|cooking|woodworking|farming|baking|"
        r"American history|history of the|working in|raising children|financial literacy)\b"),
     rx(r"\b(?:writ\w*|publish\w*|printing|print\w* edition|hardback|hardcover|paperback|"
        r"ebook|edited|editing|ISBN|manuscript|book cover|bestseller|launch(?:ing)?|"
        r"finish(?:ing)?|self[ -]publish\w*|illustrat\w*|reads?|readers?|read aloud|"
        r"page\w*|chapters?|collection|stories|author\w*)\b")),
    ("creator_noninteractive_recording", "film & video/|art/|music/|journalism/|publishing/",
     rx(r"\b(?:my|our) (?:very )?(?:first |second |third |debut |new |latest |upcoming |"
        r"original |next )?(?:albums?|EP|LP|music videos?|documentary films?|documentary|"
        r"feature films?|short films?|animated shorts?|TV pilots?|television pilots?|web series|"
        r"comedy sketches?|podcast(?: series)?|radio show)\b|"
        r"\b(?:post[ -]production for|production of|help (?:fund|finish|produce)|"
        r"completing|filming|shooting|record(?:ing)?) (?:the |our |my |an? )?"
        r"(?:documentary|film|feature film|music video|debut album|concert album|"
        r"new album|radio series|web series|TV pilot)\b"),
     rx(r"\b(?:camera|footage|costumes|cast|crew|filmmaker|arrang\w*|soundtrack|"
        r"shoot\w*|film\w*|edit\w*|record\w*|cutting|mix\w*|master\w*|"
        r"concert|songs?|studio|vocal\w*|post[ -]production|screenplay|director|"
        r"produc\w*|premiere|film festival|episodes?|star\w*|YouTube|"
        r"framing|fund\w*|studio time|stream\w*|live session|"
        r"tour\w*|perform\w*|pressing|musicians?|singers?|guitar|concert)\b")),
    ("creator_established_deck", "games/playing cards|art/|design/|crafts/",
     rx(r"\b(?:standard (?:deck|playing cards)|standard (?:52|54)[ -]card|"
        r"poker[ -]size[d]? (?:deck|playing cards)|"
        r"(?:52|54)[ -]cards? (?:deck|playing cards)|deck of (?:52|54)|"
        r"for (?:poker|canasta|bridge|cribbage|cardistry|Texas Hold[’']?em)|"
        r"cardistry deck|deck for (?:poker|canasta|bridge|cribbage))\b"),
     rx(r"\b(?:playing cards|jokers?|deck|aces?|court cards?|USPCC|United States Playing Card|"
        r"printed by Bicycle|cardistry|card stock|suit\w*|spades|face cards)\b")),
    ("creator_fixed_board_mechanics", "games/tabletop games|games/playing cards|games/live games",
     rx(r"\b(?:deck[ -]build\w*|worker[ -]placement|trick[ -]taking|roll[ -]and[ -]write|"
        r"push[ -]your[ -]luck|deduction card game|tile[ -]placement|"
        r"set collection|abstract strategy game|drafting card game|"
        r"word association game|trivia game|party game|memory game|"
        r"matching game|dexterity game)\b"),
     rx(r"\b(?:board games?|card games?|party games?|family games?|"
        r"deck[ -]build\w*|card[ -]draft\w*|game of words?|tricks?|"
        r"stack(?:ing)? blocks|fast[ -]paced|[2-9][ -]players?|"
        r"victory points?|matching|bidding|collect(?:ing)? cards|"
        r"minutes? to play|play(?:s)? in \d+ minutes?)\b")),
    ("creator_digital_platform_genre", "games/video games|games/mobile games|technology/apps",
     rx(r"\b(?:side[ -]scroll\w*|first[ -]person shoot\w*|fps|"
        r"2d|3d platform\w*|pixel[ -]art|8[ -]bit|16[ -]bit|"
        r"arcade shoot\w*|shmup|bullet hell|metroidvania|"
        r"real[ -]time strategy|puzzle platform\w*|twin[ -]stick|"
        r"point[ -]and[ -]click|arcade action|indie video games?|"
        r"playing online|tower defense|massively multiplayer|"
        r"visual novel|browser game|vr shooter)\b"),
     rx(r"\b(?:xbox|playstation|nintendo|steam|pc game|windows|macos|"
        r"mouse (?:and|&) keyboard|keyboard (?:and|&) mouse|unity|"
        r"unreal(?: engine)?|linux|android|ios|"
        r"on your (?:phone|smartphone|computer|console)|video games?|"
        r"google play|app store|download(?:able)? (?:game|demo)|"
        r"mobile games?|online game|platformer\w*)\b")),
    ("creator_funded_real_facility", "food/|design/|journalism/|art/|technology/|",
     rx(r"\b(?:open(?:ing)?|renovat\w*|remodel\w*|refurbish\w*|"
        r"start(?:ing)?|reopen\w*|construct\w*|"
        r"(?:fund|launch)(?:ing)?|build(?:ing)?|expand\w*) (?:up )?"
        r"(?:my |our |the |an? )?(?:first |own |new |local |community |"
        r"neighborhood |mobile |small )?(?:food trucks?|coffee shop|"
        r"restaurant|pizzeria|commercial kitchen|craft brewery|"
        r"bakery|organic farm|farm shop|vegetable garden|"
        r"community garden|community center|shelter for (?:strays|dogs|cats)|"
        r"animal shelter|photo studio|dance studio|recording studio|"
        r"classrooms? for|playground for|physical store)\b"),
     rx(r"\b(?:coffee|cook\w*|baking|food\w*|beer|fresh|"
        r"brew\w*|vegetables?|plant\w*|students?|children|"
        r"animals?|classrooms?|water|construction|opening|"
        r"equipment|lease|kitchen|customer\w*|serve|trucks?|"
        r"local|record|artists?|musicians?|film|studio|dance|"
        r"motor|parking|site|building|new location|school)\b")),
    ("creator_independent_workflow", "technology/|design/|food/|journalism/",
     rx(r"\b(?:apps?|website|software|service|marketplace|hardware|device|"
        r"online platform|mobile platform|online community|"
        r"social (?:networks?|media)|mobile (?:service|payment|tool)|"
        r"cloud[ -]based|gps (?:device|messenger)|wireless (?:sensor|network))\b"),
     rx(r"\b(?:steriliz\w+ (?:water|food|equipment)|steriliz(?:ation|ing) for (?:food|water)|"
        r"(?:input|manage|record|book|track) (?:an? |your |our )?(?:invoices?|appointments?|"
        r"inventory|payroll|medical appointments?|prescriptions?|"
        r"hours worked|calories|heart rate|blood pressure|work shifts|"
        r"attendance|medication reminders?|body temperature|workouts?)|"
        r"(?:find|hire|book) (?:a |an? |qualified |reliable |local )?(?:"
        r"babysitters?|caregivers?|caretakers?|mechanics?|photographers?|"
        r"tradespeople|subcontractors?|hair stylists?|"
        r"part[ -]time jobs?|job opportunities|restaurants?|parking spots?)|"
        r"(?:online|mobile) (?:booking|banking|billing|invoicing)|"
        r"(?:online|mobile) (?:store|shop) for (?:grocery|groceries|clothes|"
        r"clothing|cosmetics|furniture|fresh produce)|"
        r"contactless (?:payment|purchases?)|receive (?:payments|invoices)|"
        r"send (?:a |an )?(?:invoice|text message|money transfer)|"
        r"share (?:your )?(?:medical records|health records|recipes|"
        r"photography portfolio)|protect (?:your )?(?:grocery|smartphone screen|"
        r"phone screen)|order (?:takeout|food for delivery|groceries)|"
        r"schedule (?:a |your )?(?:restaurant reservations?|doctor appointments?|"
        r"patient appointments?|job interviews))\b")),
)

GAME = rx(r"\b(?:board[ -]?games?|card[ -]?games?|(?:video|computer|party|puzzle) games?|"
          r"educational games?|gaming|escape room|interactive fiction|"
          r"games? (?:mechanics|design)|game of|"
          r"gamification|gamifi\w*|your own adventures?|playing cards|monster generator|"
          r"gamemaster|game master)\b")

def separate(pitch, product, support):
    for a in product.finditer(pitch):
        for b in support.finditer(pitch):
            if a.end() <= b.start() or b.end() <= a.start():
                return a, b
    return None

def exclusion(title, pitch, category):
    title, pitch = clean(title or ""), clean(pitch or "")
    content = title + " " + pitch
    if len(pitch) < 33 or not category or TABLETOP.search(content) or MIXED_BUNDLE.search(content):
        return None, "original text too short or retained for tabletop, mapping or mixed-format review"
    if re.search(r"\b(?:includes?|include also|throw in|bundled with|as well as) (?:a |an |our |the )?(?:game|adventure|map|rules|toolkit|miniatures)\b",content,re.I):
        return None,"possibly bundled deliverables"
    for label, scope, product, support in RULES:
        if not category.startswith(tuple(prefix for prefix in scope.split("|") if prefix)):
            continue
        if label not in {"creator_established_deck","creator_fixed_board_mechanics","creator_digital_platform_genre"} and GAME.search(content):
            continue
        pair = separate(pitch, product, support)
        if not pair and label in {"creator_established_deck","creator_fixed_board_mechanics","creator_digital_platform_genre","creator_independent_workflow"}:
            a = product.search(title)
            b = support.search(pitch)
            if a and b and a.group().casefold() != b.group().casefold():
                pair = a,b
        if pair:
            a,b = pair
            return "E:"+label, f"{a.group()} | {b.group()}"
    return None,"no distinct author-stated deliverable and corroborating statement"
