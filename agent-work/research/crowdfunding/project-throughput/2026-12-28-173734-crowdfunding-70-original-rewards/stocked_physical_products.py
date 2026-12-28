"""Recognize a finished physical product bound to a concrete pledge and use."""
from positive_scope_formats import norm, words

SCOPE = words(
    r"hex\w*|table[ -]?top|role[ -]?play\w*|rpg\b|game(?:s|play|\s+rules)?\b|"
    r"world\s+maps?|regional\s+maps?|wilderness\s+travel|"
    r"adventure module|encounter tables?|campaign (?:book|guide|setting|module)|"
    r"board game|miniatures?|playmat|tiles?|terrain building|"
    r"maps? (?:generation|editor|toolkit)|additional (?:games?|adventures?)"
)
TRANSACTION = words(r"receive|includes?|shipping|delivered|your choice|one|set of|pair|early bird|pack")
PHYSICAL = words(
    r"aluminum|aluminium|bronz\w*|copper|stainless steel|solid wood|wooden|cedar|"
    r"walnut|maple|bamboo|plastic|metal|silicone|Kevlar|magnetic|handmade|"
    r"laser[ -]etched|machined|moulded|cast in|plated|hand[ -]stitched|precision made|"
    r"leather|adjustable|waterproof|biodegradable|stitched"
)
SPECIFICATIONS = {
    "phone_or_tablet_dock_and_stand": (
        r"docks?|stands?|mounts?|chargers?|charging dock",
        r"iphone|ipad|tablet|smartphone|android|mobile phone"
    ),
    "phone_or_tablet_protective_accessory": (
        r"skins?|cases?|covers?|protectors?|shades?",
        r"iphone|ipad|tablet|smartphone|android|mobile phone"
    ),
    "photography_accessory": (
        r"diffusers?|gimbals?|camera straps?|lens caps?|tripods?|lens hoods?",
        r"cameras?|lenses|dslr|gopros?|photography|flash"
    ),
    "drink_container_or_storage": (
        r"caps?|lids?|bottles?|flasks?|tumblers?|cups?|mugs?",
        r"mason jars?|keep (?:your|drinks?)|insulat\w+|drink(?:ing|s)?|"
        r"pour and store|keep (?:coffee|tea|water)|temperature|spills?"
    ),
    "consumer_carry_storage": (
        r"backpacks?|laptop case|pouches?|sleeves?|suitcases?|messenger bags?|wallets?|keychains?",
        r"laptops?|carr(?:y|ies|ying)|travel|padded|organis\w+|organiz\w+|pockets?|keys?|credit cards?"
    ),
    "consumer_optical_wear": (
        r"sunglasses|eyeglasses|eyewear",
        r"prescription|polariz\w+|uv protection|frames?|lenses"
    ),
    "sports_or_outdoor_equipment": (
        r"helmets?|rain tarps?|hammocks?|sleeping bags?|bike lights?",
        r"cycl\w+|bike|bicycle|riding|outdoor|camp\w+|outdoor|weather protection|trekk\w+"
    ),
    "consumer_electrical_cable": (
        r"usb cables?|charging cables?|micro usb|lightning cables?",
        r"charges?|charging|connect\w*|sync(?:s|ing)?"
    ),
}
RULES = {key: (words(offer), words(use)) for key, (offer, use) in SPECIFICATIONS.items()}


def fixed_product(row):
    title, pitch, story = map(norm, (row["title"], row["blurb"], row["story"]))
    rewards = [norm(reward) for reward in row["rewards"]]
    if len(story) < 225 or not rewards or SCOPE.search(" ".join((title, pitch, story, *rewards))):
        return None
    opening = " ".join((title, pitch, story[:480]))
    construction = PHYSICAL.search(story)
    if not construction:
        return None
    for key, (offer, use) in RULES.items():
        name = offer.search(title + " " + pitch)
        operation = use.search(opening)
        if not (name and operation):
            continue
        reward = next((reward for reward in rewards if offer.search(reward) and TRANSACTION.search(reward)), None)
        if reward:
            return {
                "rule": "original_fixed_consumer_product_" + key,
                "verdict": "excluded",
                "scope_evidence": {
                    "offered_product": name.group(), "intended_physical_use": operation.group(),
                    "construction_or_material": construction.group(), "same_product_in_pledge": reward[:280]
                }
            }
    return None
