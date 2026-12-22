"""Recognize independent material products and non-game operations in original pitches."""
import re
from review_csv import MIXED_BUNDLE, WIDE_GUARD
from review_narrative_formats import HOLD


def rx(p):
    return re.compile(p, re.I)


# Each alternative requires product identity and a specification or intended task in the pitch.
PRODUCTS = (
    ("electronics_manufacturing_or_lab",
     rx(r"\b(?:CNC machines?|laser engravers?|laser cutters?|soldering stations?|3D printers?|"
        r"3D scanners?|multimeters?|oscilloscopes?|signal generators?|weather stations?|"
        r"sensor boards?|microcontrollers?|Raspberry Pi (?:HAT|board)|Arduino (?:board|controller)|"
        r"circuit boards?|smart plugs?|smart thermostats?|voltage regulators?|robotic arms?|"
        r"electric motors?|solar chargers?|charge controllers?|synthesizers?|synthesisers?)\b"),
     rx(r"\b(?:circuit|microcontroller|sensors?|GPIO|Arduino|Raspberry Pi|Octoprint|motor|"
        r"millimeters?|millimetres?|voltage|amperes?|milliseconds?|Watt\w*|PWM|solder|"
        r"plastic|filament|engraves?|alumini?um|powered|USB|LED|wood|synthesis|chords?|MIDI)\b")),
    ("aerial_or_transport_equipment",
     rx(r"\b(?:drones?|quadcopters?|remote[ -]controlled gliders?|racing bikes?|folding bikes?|"
        r"bicycle hubs?|bicycle racks?|motor scooters?|electric scooters?|safety helmets?|"
        r"windshield wipers?|car consoles?|baby strollers?|rearview mirrors?)\b"),
     rx(r"\b(?:rotors?|propellers?|flight times?|aerial photography|flight control\w*|"
        r"pilots?|flying|aerodynamic|remote control|airborne|pedals?|wheels?|batter\w*|"
        r"alumini?um|titanium|folding|cycl\w*|motor\w*|vehicle|towing|visibility|brakes?|road)\b")),
    ("wearable_or_textile",
     rx(r"\b(?:jackets?|hoodies?|raincoats?|vests?|leggings|underwear|jeans|dresses|sweaters?|shirts?|"
        r"swimsuits?|sports bras?|wristwatches?|sneakers?|shoes|slippers?|socks|sandals|fleece|rainwear)\b"),
     rx(r"\b(?:waterproof|breathable|cotton|polyester|fabric|wool|nylon|linen|leather|hemp|"
        r"spandex|denim|handmade|handcrafted|footwear|heel|wear it|merino|cashmere|washed)\b")),
    ("bag_or_storage",
     rx(r"\b(?:organizers?|organisers?|backpacks?|luggage|suitcases?|packing cubes?|laptop bags?|"
        r"messenger bags?|wallets?|carry[ -]ons?|picnic baskets?|storage racks?|storage boxes|"
        r"briefcases?|travel cases?|tote bags?)\b"),
     rx(r"\b(?:strap|waterproof|zipper|zips|ripstop|nylon|locking|liters?|litres?|fabric|"
        r"leather|everyday carry|compression|compartments?|carry[- ]on|reusable|fabric|trips?|airline)\b")),
    ("kitchen_or_food_preparation",
     rx(r"\b(?:blenders?|coffee makers?|coffee grinders?|espresso machines?|skillets?|teapots?|"
        r"coffee brewers?|frying pans?|cooking pans?|water bottles?|drink bottles?|mugs?|tumbler\w*|"
        r"chopping boards?|pressure cookers?|sous[ -]vide|induction (?:hob|stove)|cooking grids?|"
        r"portable grills?|pizza ovens?|cookware|utensils|kitchen scales?|thermos|lunch boxes|drinkware)\b"),
     rx(r"\b(?:stainless[ -]steel|dishwasher|dishwasher[ -]safe|double[ -]wall|insulat\w*|grind settings?|"
        r"food[ -]grade|cooking|ice[ -]cold|keeps? (?:your|drinks?)|barista|beverages?|reusable|"
        r"heat resistance|bottles?|ceramic|titanium|flavour|flavor|grills?|carafe|food prep)\b")),
    ("personal_care_or_pet_equipment",
     rx(r"\b(?:electric toothbrush|toothbrushes|toothbrush|razors?|shavers?|hair dryers?|straighteners?|"
        r"litter boxes?|cat litter|pet feeders?|dog leashes?|pet collars?|pet harnesses?|"
        r"aquarium filters?|aquarium lights?|pet water fountains?|cat carriers?|pet carriers?|"
        r"hairbrushes|shampoo|conditioners?|face creams?|skin care|skincare|soap bars?)\b"),
     rx(r"\b(?:hair|skin|electric|groom\w*|clean\w*|odor|odour|tooth|teeth|sensitive|"
        r"cartridge|feeding|pets?|stress[ -]free|rechargeable|clumping|refill\w*|"
        r"stainless|food[ -]grade|hydration|bacteria|waste|scent)\b")),
    ("audio_photo_or_phone_hardware",
     rx(r"\b(?:earbuds?|headphones?|microphones?|speakers?|amplifiers?|guitar pedals?|"
        r"wireless chargers?|power banks?|powerbanks?|lens adapters?|light meters?|camera lenses|"
        r"camera bags?|camera straps?|camera sliders?|tripods?|camera mounts?|"
        r"phone mounts?|phone stands?|phone holders?|phone cases?|camera stabiliz\w*|"
        r"action cameras?|projectors?|dash cams?|dashcams?|webcams?)\b"),
     rx(r"\b(?:battery|recharge\w*|(?:USB|Bluetooth|,\s*HDMI)|wireless|audio|"
        r"stereo|decibels?|wattage|W RMS|wide[ -]angle|megapixels?|hands[ -]free|"
        r"lens|sensor|camera|guitar|recording|lighting|output|durable|noise|capture)\b")),
    ("workshop_or_home_fixture",
     rx(r"\b(?:desk lamps?|LED lamps?|LED light strips?|floor lamps?|night lights?|"
        r"work[ -]benches|work[ -]bench|worktables?|screwdrivers?|drill bits?|socket sets?|"
        r"workout benches|exercise bikes?|dumbbells?|kettlebells?|electric bikes?|e-bikes?|"
        r"cycling lights?|bike locks?|bicycle locks?|bike helmets?|bicycle helmets?|"
        r"standing desks?|office chairs?|desk chairs?|camping chairs?|camping stoves?|sleeping bags?)\b"),
     rx(r"\b(?:bits?|batter\w*|torque|waterproof|stainless[ -]steel|titanium|"
        r"toolkit|warmth|fastening|adjustable|ergonomic|fold\w*|lumens?|red light|light\w*|"
        r"solar|watt\w*|kilometer\w*|mph|riding|ride|outdoors|back[ -]support|fabric|"
        r"built in|portable|seat heights?|furniture|mattress|memory foam|home gym|lifts?)\b")),
)

NON_GAME_SOFTWARE = (
    rx(r"\b(?:apps?|software|plugins?|websites?|digital platforms?|web platforms?|mobile platforms?|"
       r"mobile service|Chrome extension|online tool|online service)\b"),
    rx(r"\b(?:schedule appointments?|manage (?:invoices?|appointments?|inventory|(?:your )?budget|"
       r"patient records|medical records)|meal prep|recipe (?:planner|manager|finder)|medical appointments?|"
       r"record blood pressure|monitor blood pressure|plant care|water your plants|food delivery|"
       r"airport parking|vehicle maintenance|pay (?:your )?bills?|track (?:calories|expenses?|"
       r"invoice\w*|sleep|activity|water intake|your period)|"
       r"household budgets?|school attendance|local volunteering|housing listings?|job interviews?|"
       r"document scanning|video editing|language lessons?|automatic invoicing|rental bookings?|"
       r"organize (?:family photos|recipes|medical prescriptions)|send invoices|file taxes)\b"),
)


def exclusion(title, pitch, category):
    if len(pitch) < 38 or any(p.search(title + " " + pitch) for p in (MIXED_BUNDLE, WIDE_GUARD, HOLD)):
        return None, "Mixed, games, mapping or insufficient text"
    for label, item, detail in (*PRODUCTS, ("stated_non_game_software_workflow", *NON_GAME_SOFTWARE)):
        named_in_title = item.search(title)
        named_in_pitch = item.search(pitch)
        if not (named_in_title or named_in_pitch):
            continue
        for spec in detail.finditer(pitch):
            if named_in_title and named_in_title.group().casefold() != spec.group().casefold():
                return f"E:creator_{label}", f"{named_in_title.group()} (title) | {spec.group()}"
            if named_in_pitch and not (named_in_pitch.start() < spec.end() and spec.start() < named_in_pitch.end()):
                if abs(named_in_pitch.start()-spec.start()) <= 115:
                    return f"E:creator_{label}", f"{named_in_pitch.group()} | {spec.group()}"
    return None, "No concrete product and separate specification"
