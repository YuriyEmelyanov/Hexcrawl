"""Screen directly described ordinary goods and explicitly authored media."""
import re
from review_csv import MIXED_BUNDLE
from review_feb2026_native_snapshot import HOLD, RPG
from review_creator_offer_v5 import HOLD_PROJECT


def patterns(*values):
    return tuple(re.compile(value, re.I) for value in values)


GUARDS = patterns(
    r"\b(?:supplement|playbooks?|rulebook|5e|d20|DnD|DCC|OSR|"
    r"adventures? for .{0,25}players|storytelling game|playing as|make your own (?:game|story)|"
    r"dice[- ]based|actual[ -]play|campaign kit|creature stats|"
    r"solo (?:journaling|adventure|campaign)|rules to (?:play|create)|"
    r"worldbuilding|tabletop|gameplay|campaign companion|choose[- ]your[- ]own|"
    r"bonus (?:game|guide|zine|map|book)|and other (?:rewards|games)|"
    r"and much more|and more to come|gamified|stretch goal (?:game|rulebook|map))\b",
)

FORMATS = (
    ("standard_card_deck", ("games/playing cards", "art/", "design/"),
     r"\bplaying card(?:s| decks?)\b",
     r"\b(?:casino deck(?:s)?|52[- ]cards?|[45][0246][- ]card deck|(?:four|standard) suits?|"
     r"custom (?:court cards|face cards|card backs)|"
     r"(?:traditional|collect(?:ors?|ible)) playing cards|deck (?:of |for )(?:poker|blackjack|playing cards)|"
     r"cardistry|(?:bridge|poker)[- ]size|printed by USPCC|Bicycle (?:stock|playing))\b"),
    ("print_fiction_edition", ("publishing/", "art/books"),
     r"\b(?:special edition|limited edition|hardback|hardcover|paperback|novel|book [1-9]|book (?:one|two|three))\b",
     r"\b(?:books? [1-9] of (?:the |my |a )?|books? (?:one|two|three) of|"
     r"fantasy romance for readers|a (?:stand[- ]alone |new |cozy |dark |historical )?"
     r"(?:romance |fantasy |crime |literary |historical |mystery )?novel (?:about|by|featuring|for|that follows)|"
     r"(?:cloth[- ]bound|sprayed|stencilled|stenciled|gilded) (?:book |page )?edges|"
     r"foil(?:ed|ing) (?:dust jacket|hardcover|lettering)|"
     r"(?:printed|released|available) in (?:hardcover|paperback)|signed (?:and numbered )?(?:hardbacks?|hardcovers?|paperbacks?))\b"),
    ("noninteractive_screen_media", ("film & video/", "film & video"),
     r"\b(?:pilot(?: episode)?|short[- ]film|animated (?:short|movie|film|pilot)|feature(?:[- ]length)? film|documentary|"
     r"film adaptation|TV series|film production)\b",
     r"\b(?:hand[- ]animated|stop[- ]motion animation|traditional (?:2D |hand[- ]drawn )?animation|"
     r"voiced by|shot on (?:film|location)|fund (?:our |the )?(?:production|filming|shoot)|"
     r"cinematic story about|a .{0,24} story that follows|"
     r"short (?:film|movie) following|script written by|"
     r"independently (?:produced|directed)|premiere at|"
     r"budget for (?:production|filming|post[- ]production)|"
     r"crew of (?:independent |student )?filmmakers?)\b"),
    ("specific_consumer_product", ("technology/", "design/", "fashion/", "crafts/", "art/"),
     r"\b(?:mechanical watch|field watch|enamel pins?|acrylic keychains?|thermos|"
     r"tail ?lights?|ratchet|indicator lamp|wireless transmitter|"
     r"backlit keyboard|hair (?:clips?|claw)|rice cooker|desktop fan|"
     r"sewing machine|mixer tap|portable projector|soldering station|bike computer)\b",
     r"\b(?:stainless steel (?:body|case|bits?)|\d+\s*(?:Nm torque|kPa|IPX[0-9])|USB[- ]C charging|"
     r"automatic (?:watch )?movement|mechanical (?:watch )?movement|"
     r"sapphire (?:glass|crystal)|skeleton movement|"
     r"programmable (?:tail ?light|light patterns)|"
     r"(?:hard|soft) enamel (?:pins?|set)|enamel pin (?:designs|collection|set)|"
     r"precision[- ]milled|aircraft[- ]grade aluminum|"
     r"dual (?:fan|sensors?)|built[- ]in (?:Wi-Fi|video)|"
     r"(?:portable|rechargeable) battery|wireless HDMI|"
     r"customized (?:hair|light|colour|colors?)|clips? (?:made of|crafted from))\b"),
    ("set_recipe_or_farming_product", ("food/", "food"),
     r"\b(?:sauces?|flatbreads?|breads?|gelatos?|cultured (?:salmon|fish)|pastries|"
     r"coffee blend|organic tea|focaccia|cupcakes?|cookies?|muffins?|baker\w*|dietary (?:foods?|products?)|restaurant)\b",
     r"\b(?:locally sourced ingredients|made (?:from scratch|with real [\w-]+ ingredients)|"
     r"baked (?:fresh|daily|to order)|[\w-]+ free (?:bread|baking|dough)|"
     r"(?:whole|traditional|plant[- ]based|natural) ingredients|"
     r"roasted (?:beans|by|daily)|preservative[- ]free|"
     r"(?:artisan|homemade) (?:bread|pastries|sauces?|cupcakes)|"
     r"own (?:signature |unique )?recipes?|listed (?:nutrition|ingredients))\b"),
)

RULES = [(name, families, *patterns(name_rx, detail_rx)) for name,families,name_rx,detail_rx in FORMATS]


def rule(title, pitch, category):
    if len(pitch) < 27 or len(pitch.split()) < 4:
        return None, None
    combined = title + " " + pitch
    if any(guard.search(combined) for guard in (HOLD,RPG,HOLD_PROJECT,MIXED_BUNDLE,*GUARDS)):
        return None, None
    for label, families, product, detail in RULES:
        if category.startswith(families) and (name := product.search(title)) and (evidence := detail.search(pitch)):
            return "E:creator_describes_" + label, f"{name.group()} | {evidence.group()}"
    return None, None
