"""Credit original pitch only when its named object and independently stated physical or digital operation agree."""
import json
from pathlib import Path
import sys

import direct_offer_clauses as scan
from scope_products import RISK, clean, words

FAMILIES = (
    ("music_practice_hardware",
     r"guitar tuners?|guitar capos?|guitar amplifiers?|guitar pickguards?|guitar strings?|"
     r"guitar cabinets?|guitar cables?|guitar wall hangers?|violin bows?|"
     r"pedal boards?|headphone stands?|piano keyboards?|ukulele strings?|bass amplifiers?",
     r"fret\w*|neck|cables?|tuning|instrument\w*|strings?|tone|amplifi\w*|pedals?|pickups?|"
     r"volume|amp|bypass|signal|plug|chords?|sound|rhythm|guitarist\w*"),
    ("lighting_and_security",
     r"portable (?:work|camping|reading) lights?|rechargeable flashlights?|led lanterns?|"
     r"bike headlamps?|solar (?:porch|garden|outdoor) lights?|porch lamps?|security cameras?|"
     r"wireless doorbells?|wireless door locks?|motion detecting lights?|smart padlocks?|"
     r"smoke detectors?|carbon monoxide alarms?",
     r"lumens?|watt\w*|charg\w*|motion|battery|sensors?|light\w*|mount\w*|lock\w*|"
     r"video|front door|alarm|bluetooth|wireless|door\w*|dark|bright|outdoor|leds?"),
    ("weather_and_moisture",
     r"weather stations?|weather monitors?|automatic rain gauges?|soil moisture sensors?|"
     r"soil moisture meters?|thermometers? for|pool thermometers?|pool cleaners?|"
     r"wireless temperature sensors?|measuring humidity|garden sprinklers?|water quality monitors?",
     r"temperatur\w*|humid\w*|pressure|moisture|sensors?|thermom\w*|garden|pool|pump\w*|"
     r"water\w*|droplets?|ph level|wifi|bluetooth|soil|plants?|batter\w*"),
    ("physical_sound_control",
     r"bluetooth transmitters?|wireless audio receivers?|podcast microphones?|usb microphones?|"
     r"phono preamps?|portable record players?|vinyl record cleaners?|record cleaning brushes?|"
     r"acoustic foam panels?|speaker enclosures?|microphone stands?|headphone splitters?|"
     r"car audio amplifiers?|home theater speakers?",
     r"sound|audio|stereo|bluetooth|wireless|record\w*|musician\w*|noise|channel\w*|"
     r"speakers?|frequency|listening|mono|microphone|acoustic"),
    ("personal_care_hardware",
     r"toothbrush holders?|electric toothbrushes?|dental flossers?|floss dispensers?|"
     r"hair clippers?|electric shavers?|makeup organizers?|hair straighteners?|"
     r"manicure sets?|compact hair dryers?|sunscreen dispensers?|toothpaste dispensers?",
     r"teeth|tongue|fingernail\w*|hand\w*|hair|brush\w*|squeeze\w*|skin|"
     r"groom\w*|clean\w*|wash\w*|trim\w*|battery|toothpaste|recycl\w*"),
    ("coffee_dairy_and_meals",
     r"portable coffee makers?|manual coffee grinders?|manual espresso (?:makers?|machines?)|"
     r"milk frothers?|milk pitchers?|food scales?|grill thermometers?|kitchen timers?|"
     r"silicone baking mats?|glass food (?:storage|containers?)|pasta makers?|ice cube trays?|"
     r"ice cube mold\w*|wine bottle coolers?|water bottles? with|vacuum food containers?",
     r"espresso|coffee|brew\w*|coffee beans?|grind\w*|coarse|ounces?|herbs?|chill\w*|cook\w*|bake\w*|"
     r"recycl\w*|temperature|wash\w*|mixture|drink\w*|steel|plastic|tasty|grams?|recipes?|kitchen"),
    ("travel_and_laundry",
     r"packing cubes?|laundry bags?|laundry baskets?|portable washing machines?|"
     r"portable clothes dryers?|garment steamers?|garment bags?|suitcase organizers?|"
     r"luggage scales?|travel pillows?|compression packing bags?|suitcase wheels?|shoe dryers?",
     r"suitcase|luggage|travel\w*|pack\w*|clothes|laundry|dryer|garment\w*|fold\w*|"
     r"portab\w*|wash\w*|airline|trip\w*|pockets?|weigh\w*|fit|carry"),
    ("equipment_for_animals",
     r"dog grooming brushes?|dog paw washers?|grooming tables?|portable dog kennels?|"
     r"bicycle dog carriers?|bird cages?|rabbit hutches?|chicken coops?|automatic pet feeders?|"
     r"pet fountains?|cat litter mats?|cat climbing shelves?",
     r"dog|dogs|cat|cats|pets?|animal\w*|groom\w*|chicken|coop|paws?|owners?|"
     r"brush\w*|kennel|clean\w*|fur|hair|feeding|feeders?|water"),
    ("body_position_and_health",
     r"lumbar cushions?|acupressure mats?|massage balls?|massage guns?|neck massagers?|"
     r"finger splints?|knee braces?|wrist supports?|ankle supports?|"
     r"blood glucose monitors?|blood pressure monitors?|blood oxygen monitors?",
     r"blood|pressure|neck|wrist|ankle|knee|back|sore|pain|muscle\w*|posture|"
     r"measure\w*|relax\w*|adjust\w*|track\w*|compress\w*|wear\w*"),
    ("small_workshop_tool",
     r"wood chisels?|bench vises?|precision screwdrivers?|cordless screwdrivers?|"
     r"soldering irons?|soldering stations?|heat guns?|glue guns?|wood routers?|"
     r"screwdriver bits?|drill bits?|band saws?|table saw fences?|rotary cutters?|fabric shears?",
     r"tool\w*|wood\w*|metal|wire\w*|cut\w*|grip|temperature|glue|screw\w*|drill\w*|"
     r"steel|leather|needle|solder\w*|carv\w*|craft\w*|construction"),
    ("device_accessories",
     r"laptop cooling pads?|power strips?|surge protectors?|usb hubs?|usb dongles?|"
     r"charging docks?|car phone holders?|cell phone chargers?|wired charging stations?|"
     r"cable organizers?|cable clips?|cord organizers?|power banks?|wall chargers?",
     r"your (?:phone|laptop|computer)|tablet|cords?|cables?|charg\w*|electronics|"
     r"wall outlet|power outlet|laptop|portable|volts?|amp\w*|power\w*|battery|usb|wireless"),
    ("everyday_specialized_software",
     r"calorie counter app|practice metronome app|digital tuner app|timekeeping app|"
     r"tip calculator app|receipt scanner app|photo printing app|invoice scanning app|"
     r"voice dictation app|vocabulary flashcard app|appointment reminder app|"
     r"pet feeding app|family calendar app|public transit app|password manager app",
     r"android|iphone|ios|scanner\w*|schedule|scan\w*|record\w*|organize|"
     r"log\w*|track\w*|phone|notifi\w*|users?|share\w*|automatic\w*|speech"),
    ("textile_and_shoe_maintenance",
     r"shoe polish|shoe cleaning kits?|leather conditioners?|portable shoe shine kits?|"
     r"dress shoe insoles?|shoe stretchers?|running shoe insoles?|no.tie shoelaces?|"
     r"lint removers?|fabric shavers?|leather sewing kits?|folding ironing boards?",
     r"leather|shoe\w*|laces?|clean\w*|wash\w*|lint|shine|polish|"
     r"finished|fabric|cotton|wool|clothes|garment|comfort|durab\w*"),
)
RULES = [(name, words(item), words(detail)) for name, item, detail in FAMILIES]
GUARD = words(r"themed after|based on a game|for game masters?|new edition|"
              r"for figurines?|for miniatures?|role playing|campaign setting|"
              r"for scale models?|fictional town|virtual|interactive story")
INTRO = words(r"we (?:make|build|design|invent|manufacture|produce)|"
              r"we.ve (?:built|designed|invented|made|created)|"
              r"designed (?:to|for)|"
              r"(?:world.s|our|the) (?:first|smallest|best|lightest|most)|"
              r"works with|features|connects? to|compatible with|protects? your|"
              r"allows you to|fits? (?:your|a|an|in)|keeps? your|make your|"
              r"helps? you|made (?:from|for)|includes? the")


def identify(row):
    title, pitch = (clean(row.get(k)) for k in ("title", "pitch"))
    alternates = json.dumps(row.get("alternate_offer_texts") or [], ensure_ascii=False)
    if RISK.search(" ".join((title, pitch, clean(row.get("profile_blurb")), alternates))) or GUARD.search(title + " " + pitch):
        return False

    items = []
    for group, product, usage in RULES:
        exact_title, exact_pitch = product.search(title), product.search(pitch)
        if not exact_title and (not exact_pitch or exact_pitch.start() > 80):
            continue
        if not exact_title and not INTRO.search(pitch[:120]):
            continue
        text = pitch if not exact_pitch else pitch[:exact_pitch.start()] + " " + pitch[exact_pitch.end():]
        used = next((evidence for evidence in usage.finditer(text)
                     if evidence.group() not in (exact_title or exact_pitch).group()), None)
        if used and len(pitch.split()) >= 8:
            items.append((group, "specified_function_in_original_pitch", (exact_title or exact_pitch).group(), used.group()))
    return items[0] if len(items) == 1 else None


if __name__ == "__main__":
    scan.identify = identify
    scan.main(*map(Path, sys.argv[1:]))
