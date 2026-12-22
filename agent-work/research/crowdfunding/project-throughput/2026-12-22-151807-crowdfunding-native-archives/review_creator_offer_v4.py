"""Verify additional narrow, plainly stated creator offers in original pitches."""
import re

from review_csv import MIXED_BUNDLE
from review_creator_offer_v2 import PROTECTED
from review_creator_offer_v3 import ADDITIONAL_HOLD
from review_feb2026_native_snapshot import HOLD, RPG


TABLETOP = re.compile(
    r"\b(?:DnD|[35](?:\.5)?e[- ](?:compatible|adventure|module|rules?)|"
    r"(?:[35]\.5|[35])e|DCC|OSRIC|B/X|BFRPG|Dungeon(?:s|master)?|DMs?|"
    r"game masters?|GMs?|player characters?|campaigns? (?:setting|book|tool)|"
    r"roleo|rollenspiel|jeux? de r[oô]le|juegos? de rol|jogos? de RPG|"
    r"sandbox|(?:point|hex|overland)[ -]?crawl|gazetteers?|wilderness|"
    r"lore (?:book|and world)|book (?:of encounters|of quests)|"
    r"miniatures?|\bSTLs?\b|gameplay|level [0-9]+|game development|"
    r"board games?|bonus (?:book|reward)|stretch goals? includes?|"
    r"an? (?:adventure|campaign|setting) for)\b", re.I
)

PATTERNS = [
    ("creator_specifies_film_format", ("film & video/", "film & video"),
     r"\b(?:documentary (?:film |series )?(?:about|explor(?:ing|es)|follow(?:s|ing)|chronicl(?:es|ing)|"
     r"that (?:explores|follows|captures|documents|tells)|on (?:the |how |why ))|"
     r"(?:short|feature[- ]length|animated|narrative|comedy|independent|student) "
     r"(?:[\w-]+ ){0,3}(?:film|movie) (?:about|inspired by|set (?:in|during)|"
     r"follow(?:s|ing)|that (?:explores|follows|tells|takes place))|"
     r"short (?:film|movie) (?:written|directed|produced) by|"
     r"(?:court m[ée]trage|Kurzfilm|cortometraje) (?:de |von |sobre |about |[àa] propos))\b"),
    ("creator_specifies_sound_recording", ("music/", "music", "journalism/audio"),
     r"\b(?:record|recording|mix|mixing|master|mastering|press(?:ing)?|releas(?:e|ing)|"
     r"publish(?:ing)?)\b[^.!?]{0,30}\b(?:debut |first |second |third |fourth |new |latest |"
     r"acoustic |studio |solo |jazz |independent |vinyl |[\w-]+[- ]track ){0,4}"
     r"(?:vinyl record|studio album|full[- ]length (?:album|record)|(?:music|song) album|"
     r"soundtrack album|music EP|album of (?:songs|music|recordings)|"
     r"record of (?:songs|music|performances))\b"),
    ("creator_specifies_journalism", ("journalism/", "publishing/", "photography/"),
     r"\b(?:a (?:print |quarterly |independent |online |digital |monthly ){0,3}"
     r"(?:magazine|periodical|newsletter) (?:focusing on|dedicated to|covering|"
     r"about|reporting on) (?:politics|health|music|science|fashion|food|"
     r"sports|automotive|cars|photography|film|climate|business|literature|"
     r"architecture|design|artists?|culture|queer(?: culture)?|theater|theatre|"
     r"local (?:news|politics|artists|writers|events)|our (?:town|city)))\b"),
    ("creator_specifies_practical_hardware", ("technology/", "design/", "fashion/"),
     r"\b(?:folding (?:spiked|tripod)|DLP projector|"
     r"SSD enclosure|NVMe up to [0-9]+TB|USB[- ]C charging (?:hub|dock|station)|"
     r"(?:full[- ]HD|1080p|4K) .{0,14}(?:projector|webcam|dash[- ]?cam|digital camera)|"
     r"(?:Wi-Fi|Bluetooth) .{0,15}(?:headphones|earbuds|speaker|audio transmitter)|"
     r"interchangeable (?:nozzles|camera lenses)|"
     r"waterproof (?:running shoes|jacket|tent|motorcycle boots)|"
     r"mechanical (?:keyboard switches|watch movement)|"
     r"derailleur (?:hanger|guard)|infrared (?:thermometer|temperature sensor)|"
     r"programmable (?:soldering iron|thermostat)|smart (?:fingerprint lock|doorbell)|"
     r"cycling (?:helmet|shoes)|ultralight (?:camping tent|sleeping bag))\b"),
    ("creator_specifies_food_production", ("food/", "food"),
     r"\b(?:opening|open|starting|start|building|fund|launching|launch|expand(?:ing)?)\b"
     r"[^.!?]{0,42}\b(?:our |my |the |a |first |new |local |small |artisan ){0,4}"
     r"(?:restaurant(?: in| serv)|bakery|food truck|coffee shop|cafe|caf[ée]|"
     r"tea shop|farm stand|ice[- ]cream (?:parlor|parlour|shop)|pizza (?:shop|restaurant)|brewery)\b|"
     r"\b(?:made|produced|sweetened|brewed) (?:in small batches|from scratch|with fresh |"
     r"with local honey|from organic (?:fruit|vegetables|milk|coffee)|with local (?:fruit|milk|vegetables))\b"),
    ("creator_specifies_craft_product", ("crafts/", "crafts", "art/", "design/", "fashion/"),
     r"\b(?:tote ?bags? with|totebags? made|embroidered patches?|"
     r"printed on [0-9]+% recycled paper|(?:ceramic|porcelain) (?:coffee mugs?|plates?|vases?)|"
     r"handmade (?:knitted |ceramic |crocheted |silver |glass |leather )"
     r"(?:bags?|coasters?|rings?|pottery|scarves|necklaces?|charms?|wallets?|mugs?|earrings?)|"
     r"(?:recycled|reusable) (?:gift wrap|packing paper|shopping bags?)|"
     r"(?:custom|handcrafted) (?:soap bars?|scented candles?|picture frames?|wooden bowls?))\b"),
]

TAGGED = [(label, prefixes, re.compile(pattern, re.I)) for label, prefixes, pattern in PATTERNS]
COMIC = re.compile(r"\b(?:comic books?|comic series|comics anthology|graphic novels?|graphic memoirs?|manga volumes?|webcomics?|trade paperback edition)\b", re.I)
COMIC_DETAIL = re.compile(r"\b(?:[0-9]+[+ -]*pages?|issue (?:# ?)?[0-9]+|volume (?:# ?)?[0-9]+|illustrat(?:ed|ions?) by|written by|print (?:edition|run)|"
                          r"colored by|coloured by|inked by|published by|story (?:about|follows)|an? .{0,28} story (?:about|follows)|"
                          r"collect(?:s|ing|ion of) (?:the |all |short |selected ){0,2}(?:issues|comics|stories))\b", re.I)


def rule(title, pitch, category):
    if len(pitch) < 34 or len(pitch.split()) < 6:
        return None, None
    combined = title + " " + pitch
    if any(guard.search(combined) for guard in (HOLD, RPG, PROTECTED, MIXED_BUNDLE, ADDITIONAL_HOLD, TABLETOP)):
        return None, None
    for label, prefixes, pattern in TAGGED:
        if category.startswith(prefixes) and (match := pattern.search(pitch)):
            return "E:" + label, match.group()
    if category.startswith(("comics", "publishing/", "art/books")):
        medium, detail = COMIC.search(combined), COMIC_DETAIL.search(pitch)
        if medium and detail:
            return "E:creator_specifies_comics_publication", f"{medium.group()} | {detail.group()}"
    return None, None
