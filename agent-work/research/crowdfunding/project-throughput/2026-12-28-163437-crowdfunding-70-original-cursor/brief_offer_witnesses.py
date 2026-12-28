"""Resolve a short creator pitch only where an itemized pledge independently confirms its scope."""
import re

from positive_scope_formats import norm, words

CROSSOVER = words(
    r"table.?top|role.play\w*|ttrpg|rpg|rpgmaker|dungeons? (?:&|and) dragons?|"
    r"game.?master|dungeon master|hexcrawl\w*|hex(?: maps?| tiles?| grid)|"
    r"world.?build\w*|encounter tables?|campaign (?:setting|module|supplement)|"
    r"regional maps?|scenario toolkit|rulebook|(?:board|card|video) games?|"
    r"interactive (?:novel|book|story)|choose your own adventure|map (?:maker|editor|generator)|"
    r"previous campaign|replacement campaign|relaunch\w*|new kickstarter"
)
SALE = words(
    r"receive|get (?:one|two|your|a|the)|includes?|pledge|pre.order|"
    r"early bird|save [£$€]|off (?:the )?retail|shipp?\w*|[1-9]\d?\s*[x×]\s+"
)
ACCESSORY = words(
    r"(?:stickers?|postcards?|pins?|decals?|keychains?|t.shirts?|wallpapers?|posters?|"
    r"photos?|prints?|sleeves?|case|cover|strap|manual|plans) (?:for|of|featuring|showing)"
)
FAMILIES = {
    "fitted_garment": (
        r"travel dress(?:es)?|raincoats?|rain jackets?|rainproof jumpsuits?|"
        r"waterproof jackets?|cycling jackets?|sleeping hood(?:s)?|swim trunks?",
        r"pockets?|fabric|zipper|fleece|\d+ size\w*|wrinkle resistant|waterproof|"
        r"coat|weatherproof|repel\w* rain"
    ),
    "household_food_preparation": (
        r"toaster ovens?|food dehydrators?|(?:coffee|espresso)(?: |-)?makers?|"
        r"coffee brewers?|french press|kitchen scales?|citrus juicers?",
        r"toast\w*|conveyor belt|dehydrat\w* (?:fruit|herbs|food)|"
        r"pour.over|brew\w*|mason jars?|ceramic base|"
        r"weigh\w* ingredients|juice extraction|whole lemons"
    ),
    "consumer_wristwatch": (
        r"(?:automatic|tourbillon|mechanical|gmt|wrist|waterproof) watch(?:es)?|"
        r"chronograph watches|wrist ?watches?|nixie (?:tube )?clocks?",
        r"on your wrist|analog dial|watch movement|watch face|lugs?|"
        r"stainless steel|timekeeping|quartz|adjust\w* the time|"
        r"wind\w* movement|watch bands?|serial number"
    ),
    "fixed_consumer_electronic_input": (
        r"rfid readers?|qr code readers?|laptop mouse ?pads?|"
        r"numeric keypads?|portable numpads?|mechanical keyboards?",
        r"arduino|raspberry pi|compatible with (?:apple|windows|mac|linux)|"
        r"keys?|wireless|desktop|usb|scans? tags?|"
        r"connect\w*|keyboard layout|numerical data"
    ),
    "fixed_tool_with_named_use": (
        r"travel irons?|fountain pens?|mechanical pencils?|lighting stands?|"
        r"camera gimbals?|flash diffusers?|irrigation controllers?|plant hangers?",
        r"hard.to.reach|touch.ups?|ink (?:cartridge|reservoir)|"
        r"refill\w*|nibs?|graphite lead|camera|tripod|lens|soil moisture|"
        r"water reservoir|plant pots?|hanging kits?|clay pots?"
    ),
    "single_consumer_carry_or_storage_object": (
        r"compression bags?|laptop bags?|camera bags?|"
        r"carry.on suitcases?|travel suitcases?|clothes organisers?|"
        r"packing cubes?|laptop case|travel organizers?",
        r"zippers?|clothing|padded|fabric|squeeze out air|compression|"
        r"laptop comput\w*|pockets?|storage|carrying capacity|compression valve"
    ),
    "consumer_tangible_jewellery": (
        r"carbon fiber rings?|glow rings?|earrings?|"
        r"gold necklaces?|enamel brooches?|silver pendants?",
        r"ear hooks?|sterling silver|carat|plated|carbon fiber|liner|twill woven|"
        r"ring size|handmade|chain length|jewellery clasps?"
    )
}
FORMATS = {name: (words(thing), words(function)) for name, (thing, function) in FAMILIES.items()}
READ_WORK = words(
    r"graphic novel|comic books?|comic series|memoirs?|historical novels?|"
    r"short stor(?:y collection|ies)|book of poems|poetry collection|cookbooks?|"
    r"hiking guides?|historical biography|photography books?|art books?|children.s picture books?"
)
READ_MIXED = words(r"tarot|oracle deck|divination deck|playing cards?|card decks?|deck of cards|collectible deck|deck")
READ_DELIVERY = words(
    r"(?:signed |printed |full.color |illustrated ){0,2}(?:hardback|hardcover|paperback|softcover) "
    r"(?:copy|edition|graphic novel|book)|(?:signed |printed )?(?:copy|edition) of (?:the|our|my|this) "
    r"(?:book|novel|comics?|collection|anthology|memoir|hiking guide|graphic novel)|"
    r"print (?:book|edition|copy)|your own (?:signed )?copy"
)
FILLER = words(r"the|with|for|and|from|kickstarter|canceled|cancelled|suspended|book|edition|new|first|one|your|world|worlds")


def quote_around(text, match):
    return text[max(0, match.start() - 70):match.end() + 105]


def named_tiers(title, tiers):
    words_title = list(re.finditer(r"[^\W\d_]{4,}", title.casefold()))
    tokens = [match.group() for match in words_title[:8] if not FILLER.fullmatch(match.group())]
    long_title = [tuple(tokens[i:i+2]) for i in range(len(tokens)-1)]
    for reward in tiers:
        folded = reward.casefold()
        for first, second in long_title:
            if re.search(r"\b" + re.escape(first) + r"[\W_]{1,6}" + re.escape(second) + r"\b", folded):
                yield reward
                break


DESCRIPTOR = words(
    r"first|best|world|release|early|our|your|limited|edition|quality|original|"
    r"newest|exclusive|unique|every|really|great|unlike|other|collectors?|powerful|"
    r"color|choice|brand|price|product|campaign|launch|remote|automatic|mechanical"
)


def same_edition(title, offered, reward):
    generic = set(re.findall(r"[^\W_]+", offered.group().casefold()))
    labels = set(re.findall(r"[^\W_]+", title.casefold()))
    labels = {word for word in labels - generic if len(word) >= 3 and not FILLER.fullmatch(word)
              and not DESCRIPTOR.fullmatch(word)}
    tier_words = set(re.findall(r"[^\W_]+", reward.casefold()))
    return bool(labels & tier_words)


def brief_offer(row):
    title, pitch, story = map(norm, (row["title"], row["blurb"], row["story"]))
    if not pitch or len(story) >= 300 or not row["rewards"]:
        return None
    rewards = [norm(reward) for reward in row["rewards"]]
    header = title + " " + pitch
    if CROSSOVER.search(" ".join((header, story, *rewards))):
        return None
    for name, (thing, function) in FORMATS.items():
        offered = thing.search(header)
        if not offered:
            continue
        for reward in rewards:
            match = thing.search(reward)
            if (not match or ACCESSORY.search(reward[:match.end()]) or not SALE.search(reward)
                    or not same_edition(title, offered, reward)):
                continue
            utility = function.search(pitch) or function.search(reward)
            if utility:
                return {"verdict": "excluded", "rule": "original_pitch_and_pledge_" + name,
                        "scope_evidence": {"actual_offer": offered.group(), "utility_detail": utility.group(),
                                           "matching_pledge": quote_around(reward, match)}}
    work = READ_WORK.search(header)
    if work and not READ_MIXED.search(" ".join((header, story, *rewards))):
        for reward in named_tiers(title, rewards):
            if (delivery := READ_DELIVERY.search(reward)) and SALE.search(reward):
                return {"verdict": "excluded", "rule": "original_pitch_and_named_fixed_reading_pledge",
                        "scope_evidence": {"creator_reading_format": work.group(),
                                           "named_title": title, "matching_pledge": quote_around(reward, delivery)}}
    return None
