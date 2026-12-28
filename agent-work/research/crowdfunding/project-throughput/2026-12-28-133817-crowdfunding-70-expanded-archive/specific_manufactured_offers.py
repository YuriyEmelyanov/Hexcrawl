"""Resolve a named hardware deliverable from matching operation and reward evidence."""
from positive_scope_formats import norm, words

MIXED = words(
    r"table.?top|role.play\w*|ttrpg|rpg|game.?master|dungeons? (?:&|and) dragons?|"
    r"adventure module|playmat|terrain kit|miniatures?|hex\w*|"
    r"game controller|board games?|card games?|video games?|"
    r"terrain tiles?|regional maps?|world ?build\w*|maps? (?:generator|editor)|"
    r"gaming|(?:also|bundled with).{0,26}(?:interactive|game)|"
    r"relaunch\w*|our previous campaign|replacement campaign"
)
HANDOVER = words(
    r"receive|we (?:will|ll) ship|get (?:one|two|your|a|the)|"
    r"take home|pre.order|one|set of|pair of|includes?"
)
MERCH = words(
    r"(?:stickers?|postcards?|pins?|decals?|keychains?|t.shirts?|"
    r"wallpapers?|posters?|photos?|prints?|sleeves?|case|cover|strap|manual|plans) "
    r"(?:for|of|featuring|with artwork of|showing) "
)
MECHANISM = {
    "functional_bicycle_or_drivetrain": (
        r"e.bikes?|bicycles?|mountain bikes?|bike frames?|bike pedals?|"
        r"electric bikes?|ebikes?|clipless pedals?",
        r"pedal assist|bottom bracket|electric motor|battery capacity|"
        r"drive train|drivetrain|cassette|disc brakes?|front suspension|carbon frame|pedal spindle"
    ),
    "household_plant_or_water_appliance": (
        r"grow lights?|plant care (?:sensor|kit)|watering (?:system|controller)|"
        r"faucet aerators?|vertical planters?|irrigation controllers?",
        r"soil moisture|pump|soil sensors?|water flow|"
        r"install (?:above|under|on|in)|mounts? (?:under|on)|"
        r"grow (?:herbs|plants)|terracotta|outdoor hoses?|"
        r"leds?|light spectrum|plant roots|water reservoir"
    ),
    "personal_clock_or_timer": (
        r"wrist ?watches?|nixie (?:tube )?clocks?|alarm clocks?|"
        r"mechanical watches|automatic watches|analog watches|solar watches|timepiece[s]?",
        r"wrist|clasp|case diameter|watch movement|watch face|mechanical movement|"
        r"water resistant|water resistance|timekeeping|quartz|nixie tubes?|tell(?:s|ing)? (?:the )?time"
    ),
    "kitchen_processing_or_measuring_appliance": (
        r"(?:citrus )?juicers?|milk warmers?|meat thermometers?|self.heating lunchbox(?:es)?|"
        r"(?:coffee|tea) brewers?|pour.over coffee makers?",
        r"temperature probe|stainless steel|temperature sensor|"
        r"squeez\w+|heating elements?|refrigerat\w*|"
        r"brewing temperature|brew water|espresso extraction|pulp|carafes?"
    ),
    "physical_audio_signal_device": (
        r"phono pre.?amps?|dj mixers?|audio interfaces?|"
        r"headphone amplifiers?|headphone amp|microphone pre.?amps?",
        r"signal (?:path|chain)|(?:audio|rca|xlr|analog) (?:input|output)|"
        r"turntable|audio (?:channel|gain)|phono cartridges?|vacuum tubes?|impedance"
    ),
    "household_electrical_switch_or_controller": (
        r"smart ?plugs?|power outlets?|wifi outlets?|"
        r"thermostats?|air ventilators?|air purifiers?|remote controlled switches?",
        r"electrical (?:outlet|socket)|relay circuit|"
        r"power consumption|voltage|air flow|hvac|heat pump|set the temperature|"
        r"radiator valves?|air (?:filter|circulation)"
    ),
}

RULES = {label: (words(product), words(implementation)) for label, (product, implementation) in MECHANISM.items()}


def same_object_pledge(product, tiers):
    for tier in tiers:
        for offer in product.finditer(tier):
            leading = tier[max(0, offer.start() - 70):offer.start()]
            ending = tier[offer.end():offer.end() + 55]
            if MERCH.search(leading) or re_mentions_accessory(ending):
                continue
            if HANDOVER.search(leading):
                return tier[max(0, offer.start() - 70):offer.end() + 190]
    return None


ACCESSORY = words(r"strap|case|cover|repair|servicing|maintenance|sticker|poster|photo|card|manual|plans")


def re_mentions_accessory(ending):
    first_word = ending.split(maxsplit=1)
    return bool(first_word and ACCESSORY.fullmatch(first_word[0].strip(".,;:()")))


def manufactured_offer(row):
    title, pitch, story = map(norm, (row["title"], row["blurb"], row["story"]))
    tiers = [norm(tier) for tier in row["rewards"]]
    if len(story) < 225 or not tiers or MIXED.search(" ".join((title, pitch, story, *tiers))):
        return None
    for label, (product, implementation) in RULES.items():
        name = product.search(title + " " + pitch)
        if not name or not product.search(story):
            continue
        if not (detail := implementation.search(story)):
            continue
        if not (pledge := same_object_pledge(product, tiers)):
            continue
        return {
            "rule": "original_named_manufactured_offer_" + label,
            "verdict": "excluded",
            "scope_evidence": {
                "named_offer": name.group(),
                "operating_detail": detail.group(),
                "matched_campaign_pledge": pledge
            }
        }
    return None
