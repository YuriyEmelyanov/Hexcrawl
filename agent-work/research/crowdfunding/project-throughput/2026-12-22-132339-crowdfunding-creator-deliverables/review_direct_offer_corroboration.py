"""Use explicit independent deliverables in original Kickstarter pitches."""
import re

from review_csv import MIXED_BUNDLE, WIDE_GUARD
from review_feb2026_native_snapshot import HOLD, RPG


STRONG_PRODUCT = [
    ("standup_performance", r"stand[- ]?up comedy (?:show|special|hour|act|routine)"),
    ("cinema_production", r"(?:[\w-]+ minute |short |feature.length |stop.motion |animated |independent |documentary )(?:animated )?(?:film|animation|movie)s?\b"),
    ("audio_production", r"(?:audiobook|audio book|radio drama|audio documentary)s?\b"),
    ("real_world_venue_or_event", r"(?:snow cone|sandwich|hot dog|taco|crepe|pizza|barbecue) (?:truck|catering)|coffee roastery|(?:fringe|dance|jazz|gospel|classical music|comedy) (?:concert|festival|showcase)"),
    ("personal_care", r"(?:handmade|vegan|organic|natural|sustainable|reusable|refillable|waterless|plant.based) (?:shampoo|conditioner|deodorant|toothpaste|toothbrush|skin care|skincare|body wash|makeup|face mask|razor|sunscreen|lip balm|moisturizer|moisturiser)"),
    ("specific_consumer_fixture", r"(?:modular|solar|retractable|portable|reusable|stainless steel|non.stick|cordless|insulated|foldable|leak.proof) (?:charging station|power bank|bottle|travel mug|clothes dryer|air purifier|cooking pot|water filter|frying pan|bicycle|bike lock|ironing board|bench|desk lamp|desk mat|phone case|bedroll|cookware)"),
    ("storage_and_electronic_device", r"USB.C (?:hub|dock|charger|power bank)|(?:mini )?SSD enclosure|microSD card reader|mechanical keyboard (?:switches|kit)|thermal camera (?:for|with)"),
    ("fabricated_real_world_material", r"(?:sterling silver|solid gold|recycled gold|kiln.fired ceramic|clay|acrylic|hand.blown glass|woven wool|merino wool|vegetable.tanned leather) (?:studs|necklace|earrings|bracelet|pendant|wallet|belt|purse|tumbler|placemats|dishes|mugs|cup|scarf|socks|sweater)s?\b"),
    ("specified_print_production", r"(?:[0-9]+[- ]page |hardcover illustrated |full.color illustrated |[0-9]+[- ]volume )(?:illustrated )?(?:children.s book|photo book|cookbook|poetry collection|short story collection|novel|graphic memoir|biography|art book)"),
    ("foreign_literal_publication", r"(?:court.métrage|long.métrage|cortometraje|largometraje|cortometraggio|lungometraggio|documentaire sur|dokumentarfilm über|poesiebuch|libro de poemas|libro de recetas|pequeña novela|roman graphique|bande dessinée (?:de|sur|qui))"),
    ("foreign_literal_craft", r"(?:joyería (?:ética|hecha a mano|artesanal|en cerámica)|bisutería artesanal|bolsos de cuero|boucles d.oreilles en (?:argent|or)|bijoux faits main|album de música|álbum de música|vinilo musical)"),
]


CONFIRMED_PRODUCT = [
    ("specified_publication", r"\b(?:cookbook|memoir|poetry|zine|magazine|book|anthology|comic|novel|biography)\w*\b",
     r"\b(?:an?|this|our|my|the first|the second)\b.{0,28}\b(?:cookbook|memoir|poetry (?:book|collection)|zine|magazine|book|anthology|comic(?: book)?|novel|biography)\s+(?:about|on|by|for|that (?:tells|illustrates|collects|follows|captures)|profiling|featuring|designed to)\b"),
    ("consumer_durable", r"\b(?:pens?|mugs?|candles?|rings?|plates?|sunglasses|lockets?|wallets?|socks?|scarves|sandals|case|bracelets?|sneakers?|shoes|charger|mask|lantern|jacket|towels?|pins?|umbrella|desk|guitar|amp|bike|lighter|journals?|notebooks?|cables?|tents?|beds?|earbuds?)\b",
     r"\b(?:made (?:from|of|using|with)|constructed (?:from|of)|designed (?:for|to)|featuring|crafted (?:from|of|with)|hand(?:made|crafted)|build from|[0-9]+\s*(?:mm|cm|inches|watts|mAh)|knitted|ceramic|titanium|stainless steel|sterling silver|carbon fiber|plush|organic|cotton|nickel|HDMI|Bluetooth|wireless|clay|recycled)\b"),
    ("ordinary_software_or_service", r"\b(?:app|platform|software|tool|plugin|website|automation|calculator)\b",
     r"\b(?:ingredient safety|decodes? ingredients|voice (?:in|into|to) (?:clear |structured |neat )*(?:text|notes)|expense (?:tracking|reports?)|finance & budget manager|screen reader|calendar (?:sync|manager)|accessible subtitles|monitor(?:ing)? (?:soil moisture|home energy|your glucose)|track(?:ing)? (?:expenses|personal spending|blood pressure)|learn(?:ing)? (?:a language|[A-Z][a-z]+ grammar)|analy[sz](?:e|is|ing) (?:analog circuits|electronic circuits|stock portfolios)|(?:diet|meal) planning|food order(?:ing)?|patient appointments?|payroll|calculate (?:tax|taxes)|manag(?:e|ing) (?:your invoices|personal budgets?)|social media focused on|photo and video sharing)\b"),
]


def compile_group(entries):
    return [(label, re.compile(pattern, re.I)) for label, pattern in entries]


DIRECT = compile_group(STRONG_PRODUCT)
PAIRED = [(label, re.compile(product, re.I), re.compile(action, re.I))
          for label, product, action in CONFIRMED_PRODUCT]
AMBIGUOUS_PRODUCT = re.compile(
    r"\b(?:GM|DM|OSR|an RPG|RPG rules|exploration rules|character sheets?|character creation|"
    r"mechanics|rulebooks?|players?|referee|adventurers?|game masters?|game rules|"
    r"rules system|playtest|adventure game|campaigns? for|tabletop|table.top|dice|miniatures?|"
    r"quests? for|world builder|solo adventure|quest books?|choose your|game\s+set\b|game in a box|"
    r"juego de rol|jeu de rôle|jeu de role|gioco di ruolo|rollenspiel|rouleaux? de jeu)\b",
    re.I,
)


def rule(title, pitch, category):
    """Return a positive-purpose exclusion evidence phrase or no decision."""
    if len(pitch) < 30 or len(pitch.split()) < 5:
        return None, None
    title_and_pitch = title + " " + pitch
    if any(guard.search(title_and_pitch)
           for guard in (HOLD, RPG, MIXED_BUNDLE, WIDE_GUARD, AMBIGUOUS_PRODUCT)):
        return None, None
    for label, pattern in DIRECT:
        evidence = pattern.search(pitch)
        if evidence:
            return "E:creator_explicit_" + label, evidence.group()
    for label, product, action in PAIRED:
        text_match = action.search(pitch)
        if text_match and product.search(title):
            in_pitch = product.search(pitch)
            if in_pitch or label == "ordinary_software_or_service":
                evidence = " / ".join(match.group() for match in (in_pitch, text_match) if match)
                return "E:creator_corroborated_" + label, evidence
    return None, None
