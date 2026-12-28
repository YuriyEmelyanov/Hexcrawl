"""Find funded commercial and creative products through disjoint original pitch and pledge witnesses."""
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import random
import re
import sys

from adjudicate_retained_creator_stories import FULFIL, GAME, MIXED, TABLE, norm, words
from reconcile import read, replay

# Each rule names a specific object in the project pitch. Ancillary details
# describe its function or manufacture and must occur in another source field.
# The same object, or a separately named fulfilment form for that object,
# must be delivered by an original public reward.

RULE_DATA = (
 ("bicycle_riding_component",r"bicycle (?:pedals?|stems?|handlebars?|locks?|wheels?|saddles?|racks?)|"
  r"bike (?:pedals?|stems?|handlebars?|locks?|wheels?|saddles?|racks?)|(?:cycling|bike) trainers?|wheelset",
  r"crank arms?|pedaling|riding comfort|spokes?|chainstay|frame geometry|tire clearance|gear ratios?|"
  r"alumin\w*|carbon fiber|seatpost|handlebar|cycling|bicycle frames?",
  r"locks?|racks?|stems?|pedals?|handlebars?|wheels?|saddles?|wheelset|trainer"),
 ("instrument_or_studio_outboard",r"guitar (?:pedals?|amplifiers?|strings?|pickups?|tuners?|capos?)|"
  r"electric guitar|bass amplifier|bass guitar|acoustic guitar|electric violin|pedalboards?|"
  r"modular synthesizers?|analog synthesizers?|drum machines?|midi keyboards?|studio monitors?",
  r"tone control|overdrive|stereo output|audio input|waveform|fm synthesis|analog circuits?|"
  r"gain control|stereo jacks?|balanced output|audio frequenc\w*|strings?|"
  r"frets?|foot ?switch|tuned to|headphones?|patch cables?",
  r"pedals?|amplifiers?|strings?|pickups?|tuners?|guitars?|violins?|pedalboards?|"
  r"synthesizers?|drum machines?|midi keyboards?|studio monitors?"),
 ("kitchen_storage_preparation",r"espresso (?:machines?|makers?)|(?:electric|portable|manual) coffee grinder|"
  r"pressure cookers?|sous[ -]vide cookers?|kitchen scales?|canning jars?|food dehydrators?|"
  r"cutting boards?|chef.s knives|pizza ovens?|portable stoves?|cast.iron cookware|"
  r"titanium cookware|cookware set|food[ -]storage containers?",
  r"grams?|cups? of|grind settings?|heating element|water reservoir|temperature|"
  r"coffee grounds?|burrs?|bpa[ -]free|capacity|stainless steel|knife blade|dishwasher|"
  r"cuts? through|handle|seasoned iron|induction stove|heavy gauge|kitchen utensil",
  r"machines?|maker|grinder|cookers?|scales?|jars?|dehydrators?|cutting boards?|"
  r"knife|knives|oven|stoves?|cookware|storage containers?"),
 ("automotive_use_product",r"car (?:phone holders?|phone mounts?|seat organizers?|dash cams?|chargers?|"
  r"battery jump starters?|bike racks?|air purifiers?|seat covers?)|tire pressure (?:monitors?|gauges?)|"
  r"automotive dash cameras?|electric vehicle charger|vehicle dash cam",
  r"rear seats?|seat belts?|vehicle dashboard|windshield|electric vehicle|gasoline|"
  r"tire pressure|car interior|rear view|driver.s seat|usb charging|vehicle battery|"
  r"car dashboard|windshield mount|engine ignition|rear camera|car seat",
  r"holders?|mounts?|organizers?|cams?|chargers?|starters?|racks?|purifiers?|covers?|"
  r"monitors?|gauges?|cameras?|dashcam"),
 ("portable_audio_or_mobile_accessory",r"bluetooth (?:earbuds?|headphones?|speakers?|receivers?|"
  r"headsets?)|wired earphones?|phone (?:batter(?:y|ies)|gimbals?|microphones?)|"
  r"usb.c hubs?|wireless (?:headphones?|earbuds?|earphones?)|portable battery pack",
  r"battery life|playback time|speaker drivers?|volume control|bluetooth pairing|"
  r"microphone input|noise canc\w*|recharge\w*|audio quality|"
  r"power delivery|fast ?charg\w*|usb plugs?|usb ports?|stereo|mah\b|ear tips?",
  r"earbuds?|headphones?|headsets?|earphones?|speakers?|receivers?|"
  r"batter(?:y|ies)|gimbals?|microphones?|hubs?|battery pack"),
 ("sports_and_fitness_use_equipment",r"weightlifting belts?|exercise benches?|rowing machines?|"
  r"resistance bands?|fitness trackers?|heart rate monitors?|climbing (?:harnesses?|shoes)|"
  r"running vests?|yoga mats?|sports (?:bras?|gloves?)|snowboard (?:bindings?|boots?)|"
  r"swimming goggles|triathlon suits?|kettlebells?|dumbbells?|roller skates?",
  r"workout|physical exercise|lifting|squat|wrist|grip|training|"
  r"body fit|adjustable straps?|traction|reps|exercise session|activity monitor|"
  r"heartrate|heart rate|waterproof|workout data|sensor|anti[ -]fog",
  r"belts?|benches?|rowing machines?|resistance bands?|trackers?|rate monitors?|"
  r"harness(?:es)?|shoes|vests?|mats?|bras?|gloves?|bindings?|boots?|"
  r"goggles|suits?|kettlebells?|dumbbells?|roller skates?"),
 ("sewing_and_leatherwork_accessories",r"sewing (?:machine|patterns?|kits?)|"
  r"embroidery (?:kits?|hoops?|patterns?)|(?:handmade|handcrafted) leather (?:wallets?|bags?|boots?)|"
  r"knitting (?:patterns?|needles?|kits?)|crochet (?:patterns?|kits?)",
  r"stitch\w*|needle\w*|knit\w*|sewing|hand ?sewn|hand ?cut|"
  r"leather thickness|fabric|cotton|threads?|yarn|embroider\w*|machine wash",
  r"patterns?|kits?|hoops?|wallets?|bags?|boots?|needles?|sewing machine"),
 ("household_cleaning_or_lighting",r"steam mops?|(?:handheld|cordless|robot) vacuums?|"
  r"dehumidifiers?|window insulation kits?|laundry bags?|laundry baskets?|"
  r"touch lamps?|floor lamps?|led (?:lamps?|bulbs?|light strips?)|"
  r"smart thermostats?|energy monitors?|water purifiers?|air purifiers?",
  r"air filter|humid\w*|filter replacement|motorized|cleaning cloth|"
  r"suction power|wall outlets?|led diodes?|lumens?|color temperature|battery|"
  r"power usage|flooring|washable|usb|electricity savings|wattage|dust bag|switches",
  r"mops?|vacuums?|dehumidifiers?|kits?|bags?|baskets?|lamps?|bulbs?|light strips?|"
  r"thermostats?|energy monitors?|purifiers?"),
 ("pet_care_hardware",r"pet feeders?|dog leashes?|dog collars?|cat scratchers?|dog harness(?:es)?|"
  r"cat trees?|automatic cat litter|automatic pet feeder|pet travel carriers?|dog beds?|"
  r"aquarium (?:lights?|filters?|pumps?)|bird feeders?|dog waste bags?",
  r"feeding schedules?|cat litter|food dispenser|leash attachment|nylon|"
  r"pet ownership|sizing chart|coat care|aquarium fish|stainless steel|"
  r"pulling force|scratching posts?|feeding time|dog walking|pet bed|bpa free",
  r"feeders?|dog leashes?|leashes?|collars?|scratchers?|harness(?:es)?|cat trees?|"
  r"cat litter|carriers?|dog beds?|filters?|pumps?|lights?|bags?"),
 ("travel_and_luggage_hardware",r"packing cubes?|carry[ -]on (?:luggage|suitcases?|bags?)|"
  r"luggage scales?|travel pillows?|compression socks?|luggage tags?|"
  r"passport (?:holders?|cases?|wallets?)|rolling suitcases?",
  r"overhead (?:bin|compartment)|carry.on limit|check.in|travel gear|"
  r"zipper|compression|strap|passport sleeve|airline|pockets?|carry handle|dimensions",
  r"packing cubes?|luggage|suitcases?|bags?|scales?|pillows?|socks?|tags?|holders?|cases?|wallets?"),
 ("desktop_fabrication_or_repair_device",r"3d printers?|laser cutters?|cnc routers?|"
  r"desktop milling machines?|laser engravers?|soldering stations?|precision screwdrivers?|"
  r"digital calipers?|rechargeable drills?",
  r"print bed|build volume|extruder|nozzle|printing temperature|"
  r"work ?piece|milling bit|stepper motor|axis control|axis travel|"
  r"torque|soldering iron|cutting thickness|laser power|millimeters?|accuracy",
  r"3d printers?|cutters?|routers?|milling machines?|engravers?|stations?|"
  r"screwdrivers?|calipers?|drills?"),
 ("named_clerical_software_workflow",r"invoice (?:tracker|management|software)|expense (?:tracker|tracking|management)|"
  r"password manager|bookkeeping (?:software|app)|grocery list app|inventory (?:app|software)|"
  r"calendar scheduling (?:app|tool)|"
  r"(?:employee|staff) scheduling|appointment booking (?:app|software)",
  r"spreadsheets?|receipts?|invoice(?:s| date)|bookkeeping|accounting|"
  r"shopping list|calendar sync|barcode scan\w*|contact list|"
  r"user accounts?|subscription|tax reporting|file export|notifications?|appointments?",
  r"license (?:key|for|to|of)|annual subscription|access to (?:the|our) (?:app|service|software)|"
  r"premium account|activation code|full version|subscription to|lifetime license"),
 ("linear_performance_recording_tier",r"concert film|recorded live performance|live concert recording|"
  r"choir album|music documentary|classical album|short film|feature film|documentary film|"
  r"nonfiction film|documentary about",
  r"camera crew|film footage|filming|shooting|recordist|"
  r"festival screening|editing|recording session|recording studio|camera work|"
  r"cinematography|venue|film score|cinematographer|sound mastering|director|performers?",
  r"physical dvd|dvd copy|download of (?:the|our|my) (?:film|documentary|recording)|"
  r"blu[ -]ray|soundtrack cd|admission to (?:the|our) screening|"
  r"private (?:film|video) link|film screening tickets?"),
 ("print_practical_instruction",r"(?:(?:gluten.free|vegan|vegetarian|regional|family) )?cookbooks?|"
  r"knitting books?|(?:art|photography) catalogs?|"
  r"poetry (?:anthologies|collections|chapbooks?)|plant identification (?:books?|guide)|"
  r"textbooks? (?:of|on|about)|sewing books?|language learning textbooks?|"
  r"iris gardening books?|baking books?",
  r"recipes?|illustrations?|index of plant|"
  r"knitting patterns?|print costs?|glossar\w*|isbn|"
  r"editing|manuscript|softcover|hardcover|chapters?|literary|"
  r"photographic plates?|color printing|binding|paper stock",
  r"hardcover|paperback|printed copy|physical copy|e[ -]?book|copy of the book|"
  r"paper edition|pdf edition|print edition|copy of (?:our|my|the) (?:cookbook|textbook|catalog)"),
)

RULES = [(label, words(pitch), words(details), words(reward)) for label, pitch, details, reward in RULE_DATA]
SUPPRESS = words(r"table ?top|game masters?|rpg|gameplay|"
                 r"random (?:world|terrain) gen\w*|map generation|scenario generator|"
                 r"(?:regional|world|wilderness|overland|subway|city) maps?|"
                 r"maps? for (?:games?|roleplaying)|living world|online adventure|"
                 r"adventure creator|roleplaying supplement|physical game|"
                 r"mystery box|miniature terrain|hex\w* grids?|world building|"
                 r"campaign setting|virtual worlds?|sandbox editor|interactive story")
DELIVERY_INTENT = words(r"you.ll (?:get|receive)|(?:will|shall) (?:receive|ship|deliver|get)|"
                        r"this (?:reward|pledge|tier) (?:includes|gets you)|"
                        r"(?:one|two|three|1|2|3) (?:x |units? of |sets? of |pairs? of )?|"
                        r"choose (?:your|a) (?:color|colour|size)|ship(?:ping|ped)|"
                        r"early[ -]bird|set of|pre[ -]order|beta access|free delivery|"
                        r"pay (?:shipping|postage)|signed copy")
CATEGORY_GUARD = words(r"design|art|technology|publishing|film|music|fashion|food|photography|crafts")


def examine(row):
    title = norm(row.get("title"))
    pitch = norm(row.get("blurb"))
    opening = title + " " + pitch
    if len(pitch) < 34:
        return None, "minimal_pitch"
    recognized = [(label, hit, spec, reward) for label, named, spec, reward in RULES
                  if (hit := named.search(opening))]
    if not recognized:
        return None, "specific_product_not_named"
    story = norm(row.get("story"))
    tiers = [norm(tier) for tier in row.get("rewards") or []]
    alternate = " ".join(norm(text) for field in ("alternate_blurbs","alternate_topic_texts","alternate_reward_texts")
                         for text in row.get(field, []))
    all_text = " ".join([opening, story, *tiers, alternate])
    if TABLE.search(all_text) or SUPPRESS.search(all_text) or MIXED.search(all_text) or GAME.search(all_text):
        return None, "mixed_or_interactive_fields"
    confirmed = []
    for label,hit,specific,fulfilled in recognized:
        technical = specific.search(story)
        secondary = specific.search(pitch)
        delivery = next((found for tier in tiers if (found:=fulfilled.search(tier)) and
                         DELIVERY_INTENT.search(tier[max(0,found.start()-85):found.end()+90])),None)
        if not delivery:
            continue
        if not technical:
            distinct = {tier for tier in tiers if fulfilled.search(tier)}
            tier_technical = next((m for tier in distinct if (m:=specific.search(tier))
                                  and m.group() != hit.group()),None)
            if not (secondary and tier_technical and len(distinct) >= 2 and
                    CATEGORY_GUARD.search(norm(row.get("source_category")))):
                continue
            technical = tier_technical
        if technical.group() in hit.group():
            continue
        confirmed.append(dict(rule="original_named_product_and_independent_destination_" + label,
                              named_product=hit.group(), original_delivery=delivery.group(),
                              concrete_function=technical.group(),
                              function_in_story=technical.string==story))
    if len(confirmed) != 1:
        return None, "conflicting_or_incomplete_positive_witnesses"
    return confirmed[0], None


def main(repo, previous, source, output):
    _, reviewed = replay(repo,previous)
    confirmed = defaultdict(list)
    hold_reasons = Counter()
    seen = 0
    for line in source.open():
        row=json.loads(line)
        if ("Kickstarter", int(row["native_id"])) in reviewed:
            continue
        seen += 1
        proof, reason = examine(row)
        if reason:
            hold_reasons[reason] += 1
            continue
        fields = ("platform","native_id","title","canonical_url","launch_utc","archive_url",
                  "source_sha256","prior_source_checkpoint","retained_local_row","source_category")
        confirmed[proof["rule"]].append({**{k:row[k] for k in fields},**proof,
                                         "verdict":"excluded","reason":"Original pitch, operation and pledge identify a tangible product or a named non-map digital workflow."})
    with (output/"original-product-decisions.ndjson").open("w") as stream:
        for records in confirmed.values():
            for record in records:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng = random.Random(5278)
    checksum = sha256()
    with source.open("rb") as stream:
        for block in iter(lambda:stream.read(2**20), b""):
            checksum.update(block)
    audit = dict(source_frame=str(source),source_sha256=checksum.hexdigest(),eligible_native_launches=seen,
                 hold_reasons=dict(hold_reasons), candidates={k:len(v) for k,v in confirmed.items()},
                 samples={k:rng.sample(v,min(18,len(v))) for k,v in confirmed.items()})
    (output/"original-product-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in audit.items() if k != "samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:5]))
