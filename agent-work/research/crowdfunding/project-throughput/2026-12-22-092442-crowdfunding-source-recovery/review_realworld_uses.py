"""Re-review unresolved author pitches with affirmatively named real-world products."""
import re
import review_join
from review_concrete_categories import CORE
from review_csv import MIXED_BUNDLE


def p(text):
    return re.compile(text, re.I)


CASE_GUARD = p(r"\b(?:board[ -]?games?|card[ -]?games?|games?|gaming|maps?|atlas|"
               r"miniatur\w*|interactive fiction|choose your own|"
               r"world[ -]building|storytelling system|playtest\w*|Dice|playing cards)\b")


RULES = (
    (
        "practical_digital_tool",
        ("technology/", "design/", "journalism/", "food/"),
        p(r"\b(?:app|application|website|web site|browser plug[ -]?in|software|service|"
          r"online marketplace|mobile platform|WordPress|Chrome extension)\b"),
        p(r"\b(?:track|manage|organize|organise|search|receive|send|reserve|schedule|"
          r"report|book|shop|list|sell|help|match|learn|compare|locate|connect|buy|store|"
          r"pick up|invest|improve|promote|discover|file|apply|order|monitor|find|calculate|"
          r"plan|add|upload|download|set up|record|make|develop|collect|crowdsource|read)\w*\b"
          r".{0,55}\b(?:medical|doctors?|health|clinics?|healthcare|fitness|exercise|yoga|"
          r"cooking|recipes?|lunch|restaurants?|menus?|groceries|grocery|coupons?|"
          r"taxes|tax|invoice\w*|bookkeep\w*|expenses|budget|bank|bookings|airline|"
          r"flights?|hotels?|mileage|rental|renters?|parking|dry cleaning|laundry|"
          r"pets?|veterinar\w*|vet|bookings?|housing|buying and selling|"
          r"apartments?|real estate|personal finance|housing|startup businesses|"
          r"calendar events?|schedule meetings?|taxis?|public transport\w*|"
          r"job seekers?|employ\w*|jobs?|career|recruit\w*|resum[ée]s?|birthdays?|"
          r"meetings?|prescriptions?|shopping lists?|blood pressure|calori\w*|"
          r"hearing|their photos|photographers?|find local music|tutors?|mathematics|"
          r"musicians?|music teachers?|music lessons?|citizens?|voting|elections?|"
          r"search for a roommate|startups|customers?|their customer reviews|"
          r"investors?|fundrais\w*|charities|crowdfunding|administrative|income|"
          r"weather forecast|public notices|transcribe|translate|sign language|"
          r"phone calls?|email|text messages?|social media accounts?|"
          r"users with allergies|damaged roads?|"
          r"heart rate|health records?|student(s| loans)?|clinical research)\b"),
    ),
    (
        "civic_or_school_activity",
        ("art/", "dance/", "journalism/", "technology/", "publishing/", "food/", "theater/"),
        p(r"\b(?:renovation|renovate|restore|build|create|establish|"
          r"open|fund|launch|upgrade|raise|equip|buy|purchase|send|"
          r"organize|organise|start|produce|install)\w*\b"),
        p(r"\b(?:school librar\w*|community librar\w*| public librar\w*|"
          r"computer lab|music lab|school theater|school theatre|school auditorium|"
          r"community studio|community kitchens?|community theatre|"
          r"community theater|school garden|community gardens?|"
          r"public garden|playground equipment|ballet school|"
          r"public art gallery|student film program|art classes|photography classes|"
          r"community performing arts center|arts education|"
          r"choir tour|school orchestra|community radio|farmers[’']? market)\b"),
    ),
    (
        "physical_product_with_spec",
        ("art/", "technology/", "design/", "fashion/", "crafts/", "food/"),
        p(r"\b(?:protective cover|candle holder|leather wallet|pencil case|travel pillow|"
          r"laptop sleeve|travel charger|carry bag|travel bag|bike saddle|"
          r"bicycle lights?|head lamps?|bike covers?|bike locks?|metal combs?|"
          r"coffee table|desk lamp|standing desk|computer desk|"
          r"camera straps?|camera rig|camera mounts?|selfie sticks?|"
          r"coffee filters?|brew(?:ing|ery) kit|pour over coffee|tasting kit|"
          r"pressure cooker|hiking shoes|slippers|skate shoes|rain boots|"
          r"wooden toys|ceramic pots?|planter(?:s)?|chef[’']?s knife|pocket knives|"
          r"portable stove|thermal flask|electric longboard|portable speaker|hearing aids?|"
          r"phone chargers?|battery pack|physical notebook|portable holder|"
          r"storage closets?|wooden boxes?|greeting cards?|postcards?)\b"),
        p(r"\b(?:manufactur\w*|production|engineer\w*|prototype|designed|patent\w*|"
          r"patent|mass product\w*|buy|make|hand[ -]crafted|hand[ -]made|"
          r"print\w*|digital production|hand[ -]drawn|material\w*|leather|"
          r"cotton|wood|ceramic|titanium|laser[ -]cut|battery|bamboo|steel|"
          r"recycl\w*|silicone|plastic|aluminum|aluminium|waterproof|"
          r"Bluetooth|portable|durable|adjustable|"
          r"sent to you|machine wash|ready for fulfillment|"
          r"customizable|replaceable|easy to use)\b"),
    ),
)


def exclusion(title, pitch, category):
    c = category or ""
    if len(pitch) < 30 or any(x.search(title+" "+pitch) for x in (CORE, MIXED_BUNDLE, CASE_GUARD)):
        return None, "uncertain creator intent or protected scope"
    for label, prefixes, product, proof in RULES:
        if c.startswith(prefixes) and (what := product.search(pitch)) and (detail := proof.search(pitch)):
            return f"E:documented_{label}", f"{what.group()} | {detail.group()}"
    return None, "need stronger project evidence"
