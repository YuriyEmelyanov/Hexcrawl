"""Credit original archived pitches that specify a practical product and its independent operation."""
from collections import Counter, defaultdict
from hashlib import file_digest
from pathlib import Path
import gzip
import json
import re
import sys
from positive_scope_formats import norm, words

BOUNDARY = words(
    r"rpg[s]?|role[ -]?play\w*|table[ -]?top|dungeons? (?:&|and) dragons?|dnd|d&d|"
    r"hex\w*|game.?master|wilderness exploration|world.?build\w*|point.?crawl|"
    r"karten?editor|map editor|maps? generator|maps? and rules|rulebook|campaign setting|"
    r"choose your own adventure|interactive (?:book|story|comic|film)|"
    r"video game|board game|card game|miniatures?|playtest\w*|"
    r"jeu[x]? (?:de r[oô]le|de plateau|de cartes)|juego[s]? de rol|rollenspiel|"
    r"relaunch\w*|second kickstarter|our previous (?:kickstarter|campaign)|"
    r"stretch goals? (?:include|add)|this includes? an? (?:adventure|setting|game)"
)
MOTIFS=[
    ("payment_or_invoicing_service",r"invoice[s]?|online payments?|payment processing|payment terminal|bookkeeping\b|accounting software",r"track expenses|sales tax|invoice (?:your|customers)|card transactions|accounting for|send invoices|payment fees|charge customers|payroll|balance sheet|receipt scanning"),
    ("crop_growing_or_pollination",r"hydroponic\w*|aquaponic\w*|pollination|beekeeping|raised garden beds?|irrigation controller",r"plant growth|growing plants|nutrient\w*|farmers? and beekeepers?|bring(?:ing)? beekeepers|grow (?:herbs|food|vegetables)|soil moisture|water your|automated watering|bee colonies|beehives?"),
    ("auto_engine_or_vehicle_maintenance",r"vehicle maintenance|car maintenance|obd-?ii|car diagnostic\w*|engine diagnostic\w*|motorcycle lift|tire inflator",r"engine codes?|can.bus|retirement of your vehicle|tire pressure|car tires|auto repair|extend tire life|load rating|engine oil|maintenance schedule"),
    ("small_business_bookings",r"appointment scheduling|online appointment[s]?|restaurant reservations?|table reservations?|online booking platform",r"book appointments|client appointments|schedule appointments|table bookings|restaurant guests|restaurant owners|book a table|reservation system|manage appointments"),
    ("transport_booking_or_delivery",r"parcel tracking|courier service|courier app|laundry service|dry cleaning service|grocery delivery|food delivery app",r"deliver to your door|track your parcel|delivery (?:drivers?|status|window)|drop.off|pick up and deliver|grocery stores?|laundry pickup|track your order|dry cleaning"),
    ("manufactured_household_utility",r"shower heads?|faucet filters?|drain strainers?|toilet paper holders?|laundry hampers?|vacuum cleaners?|floor mops?|soil moisture sensors?",r"water pressur\w*|saving water|shower water|your drain|drains? clog\w*|shower wall|hanging clothes|dirty clothes|vacuuming|suction power|clean your floor|the kitchen sink|water your plants"),
    ("barrel_aging_or_brewing_accessory",r"aging barrels?|barrel aging|beer brewing kit|homebrew\w* beer|fermentation kit|fermentation lids?",r"mature spirits|age your whiskey|spirits into|oak staves?|carbonation|fermenting\b|ferment beer|malt\b|steriliz\w*|airtight seal|ferment vegetables"),
    ("consumer_watch_or_jewelry",r"wristwatch(?:es)?|watch straps?|watch dial|wrist watch|sunglasses|eyeglasses|prescription eyewear",r"sapphire crystal|automatic movement|mechanical movement|swiss movement|watch straps?|steel case|water resistant|uv protection|polarized lenses|prescription lenses|lens coatings?"),
    ("specific_printed_reference",r"language flashcards?|(?:educational|vocabulary) flashcards?|recycling handbook|cookbook|recipe book|gardening manual|bookkeeping reference guide",r"learn (?:the |how to )?\w+ language|preserve the \w+ language|teaches? (?:you |children )?(?:words|vocabulary)|translations?|terminology|step.by.step recipes?|\d+ recipes?|ferment your|bake bread|train\w* your dog|soil fertility|accounting principles"),
    ("specific_cuisine_shop",r"open (?:a|our|my|the) (?:bakery|coffee shop|restaurant|tea house|cafe|café)|our (?:bakery|food truck|restaurant)|launching (?:our|a) (?:food truck|coffee shop)",r"bake|serving|dine.in|vegan menu|gluten.free|pastries|coffee beans|fresh roasted|fresh from scratch|our kitchen|kitchen equipment|mobile catering"),
    ("finished_calendrical_reference",r"wall planners?|wall calendars?|desk calendars?|12.month calendar|printable planners?",r"\d{4} to \d{4}|\b202[0-6]\b|month.by.month|one page per month|12 months|weekly layouts?|school holidays|daily holidays"),
    ("local_authored_event",r"paint night|local art workshops?|art workshops? for kids|community choir concert|neighborhood photography exhibition",r"instructor|teach my|take.home frames?|at the gallery|rehearsals?|at the venue|public performance|photographic prints?|session fee"),
    ("real_time_financial_tools", r"retail traders|stock screener|stock portfolio tracker|algorithmic trading journal|budgeting app|portfolio allocation tool",r"technical analysis|weekly budgets?|tag expenses|monitor spending|create categories|market data|savings goals|real.time prices|positions and trades"),
    ("accessible_medication_information",r"drug information|medication reminders?|refill reminders?|medicine information|pill dispensers?",r"to use and store medicines|medication instructions|dosage schedules|prescription bottles?|dosage times|pharmacy notifications?|missed doses|take your medication"),
    ("printed_edible_packaged_products",r"artisan chocolates?|chocolate bars?|boxes of chocolate|hot sauces?|spice blends?|seasoning blends?|loose.leaf tea",r"single.origin cocoa|sweeteners?|pepper variet\w*|scoville|ingredients?|flavou?r blends?|cacao beans|tasting notes|net weight|packaging"),
    ("custom_embroidery_or_apparel",r"embroidered patches?|embroidered patch|enamel pins?|velcro patches?|embroidered uniforms?",r"velcro backing|iron.on backing|adhesive backing|backing cards?|die.cast|stitch count|metal plating|embroidered|cotton thread|embroidered in"),
    ("real_estate_tool", r"property management software|rental property app|rental screening|property maintenance app",r"rent payments?|housing agents?|repair requests?|vacant apartments?|tenants?|landlords?|utility bills?|lease renewals?"),
    ("energy_or_consumption_monitor",r"home energy monitor|energy monitoring system|electricity meter|solar charge controller|solar panel kit",r"power consumption|watt hours?|photovoltaic|charging efficiency|electricity bills?|peak loads?|solar voltage|grid.tie"),
    ("real_world_audio_document",r"gardening podcast|history podcast|documentary podcast|science podcast|news podcast|podcast about gardening",r"soil|planting|vegetables|horticulture|interviews?|archival footage|scientific research|historical records|weekly episodes|audience questions"),
    ("standard_cardistry_or_poker_deck",
     r"playing[ -]card decks?|deck of playing cards|poker decks?|cardistry decks?|playing cards",
     r"(?:52|fifty.two) (?:playing )?cards? (?:plus|with|and) (?:two |2 )?jokers?|"
     r"hearts.{0,14}diamonds.{0,14}clubs.{0,14}spades|spades.{0,14}hearts.{0,14}clubs.{0,14}diamonds|"
     r"cardistry and (?:magic|poker)|for (?:both )?(?:magicians and cardists|cardists and magicians)|"
     r"standard (?:poker|french.suited) deck|traditional (?:poker|french.suited|52.card) deck"),
    ("conventional_divination_deck",
     r"tarot deck|tarot cards",
     r"(?:78|seventy.eight) (?:illustrated |traditional |original )?cards? for (?:divination|tarot readings?)|"
     r"traditional (?:rider.waite(?:.smith)?|marseilles) (?:deck|tarot)|"
     r"(?:major and minor|minor and major) arcana.{0,35}(?:reading|divination)|"
     r"illustrated (?:tarot )?(?:guidebook|book) for (?:divination|tarot readings?)"),
    ("sport_watercraft",
     r"fishing bobbers?|fishing reels?|fly fishing rods?|folding kayaks?|inflatable kayaks?|stand.up paddleboards?",
     r"paddle strokes?|floating decoy|fishing line|catch more fish|fishing rods?|fishing gear|portage|"
     r"folds into a backpack|inflatable hull|drop.stitch|fly fishing|anglers?|on the water"),
    ("dedicated_safety_light",
     r"bicycle lights?|bike lights?|cycling tail lights?|camping lanterns?|emergency lanterns?",
     r"rear visibility|vehicle headlights?|commuting by bicycle|night cycling|lumens?|usb charging|flash modes?|"
     r"rechargeable battery|power outage|battery life|low.light visibility"),
    ("specialized_cycling_gear",
     r"cycling helmets?|bike helmets?|pedal sets?|bicycle racks?|bicycle bike rack|bike racks?",
     r"bike frame|bicycle frames?|helmet shell|seat post|rotating pedals|carbon fiber|handlebars?|"
     r"attach(?:es)? to the tow bar|attaches to the hitch|bicycles on your car|for hauling bicycles"),
    ("printed_language_instruction",
     r"language learning flashcards?|alphabet flashcards?|literacy workbook|pronunciation workbook|handwriting workbooks?",
     r"lexic\w*|teach kids to read|learn (?:the |how to )?\w+ alphabet|phonics|cursive handwriting|"
     r"letter tracing|letter formation|(?:practice|learn) pronunciation"),
    ("single_purpose_phone_accessories",
     r"iphone docks?|iphone mounts?|iphone cases?|ipad stands?|smartphone mounts?|phone grips?|camera phone lenses?",
     r"wireless charging|protects? your phone|tripod thread|built.in kickstand|keeps your phone safe|"
     r"magnetic attachment|tempered glass|lens adapter|wide.angle lens"),
    ("fitted_pet_equipment",
     r"dog leashes?|dog harness(?:es)?|pet carriers?|gps dog collars?|automated cat feeders?|pet water fountains?",
     r"reflective stitching|leash attachment|adjustable straps?|carrying your (?:dog|cat)|"
     r"track(?:s|ing)? your dog|pets? hydrated|feed your cat|feeding schedule|leak.proof reservoir"),
    ("noninteractive_one_way_recording",
     r"full.length documentaries?|music documentary|studio album|short documentaries?|debut albums?",
     r"film festival|shooting interviews|post.production|mastering fees|vinyl pressing|"
     r"cinema release|physical cd|recorded in (?:a |the )?studio|air on public television"),

]
RULES=[(name, words(subject), words(use)) for name,subject,use in MOTIFS]


def evaluate(title,pitch):
    text=norm(" ".join((title,pitch)))
    found=[]
    for name,obj,use in RULES:
        product=obj.search(text)
        if not product:
            continue
        detail=next((m for m in use.finditer(text) if m.end()<=product.start() or m.start()>=product.end()),None)
        if detail:
            found.append((name,product.group(),detail.group()))
    return found[0] if len(found)==1 else None


local,source=map(Path,sys.argv[1:3])
with gzip.open(local/"prior-replay-cache.json.gz","rt") as s:
    cache=json.load(s)
with gzip.open(local/"legacy-credited-native.json.gz","rt") as s:
    previous={str(v) for v in json.load(s)}
previous.update(str(n) for p,n in cache["native_keys"] if p=="Kickstarter")
known={year:set(values) for year,values in cache["named_population"].items()}
rules=Counter()
records={}
conflicts=set()
counts=Counter()
for n,line in enumerate(source.open(),1):
    row=json.loads(line)
    identity=str(row["native_id"])
    if identity in previous or identity not in known.get(row["launch_utc"][:4],set()):
        continue
    title,pitch=row["title"],row["pitch"]
    if re.search(r'["]{8,}|(?:and|plus) goodies', pitch, re.I):
        counts["malformed_or_mixed_offer"]+=1
        continue
    alternate=row.get("alternate_offer_texts") or []
    counts["eligible_rows"]+=1
    if BOUNDARY.search(norm(" ".join((title,pitch,row.get("profile_blurb") or "",*alternate)))):
        continue
    candidate=evaluate(title,pitch)
    if not candidate:
        continue
    name,object_name,use=candidate
    if any((other:=evaluate(title,version)) and other[0]!=name for version in alternate):
        conflicts.add(identity)
        continue
    if identity in records and records[identity]["canonical_url"]!=row["canonical_url"]:
        conflicts.add(identity)
        continue
    fields=("platform","native_id","canonical_url","launch_utc","title","source_capture",
            "source_line","source_row_in_line","original_frame","original_frame_row","category")
    if not (row.get("canonical_url") and row.get("original_frame") and row.get("original_frame_row")):
        counts["insufficient_source_locator"]+=1
        continue
    records[identity]={**{k:row.get(k) for k in fields},"retained_source_row":n,
                       "rule":"archived_pitch_named_practical_output_"+name,"verdict":"excluded",
                       "scope_evidence":{"original_funded_output":object_name,"specific_function":use,"original_pitch":pitch[:260]}}
with (local/"stocked-bounded-practical-decisions.ndjson").open("w") as stream:
    for row in records.values():
        if str(row["native_id"]) not in conflicts:
            print(json.dumps(row,ensure_ascii=False),file=stream)
            rules[row["rule"]]+=1
with source.open("rb") as s:
    sig=file_digest(s,"sha256").hexdigest()
(local/"stocked-bounded-practical-audit.json").write_text(json.dumps({
        "held_incomplete_or_mixed":counts["malformed_or_mixed_offer"],
        "source":str(source),"source_sha256":sig,"eligible":counts["eligible_rows"],"accepted":sum(rules.values()),
        "native_conflicts":len(conflicts),"rules":dict(rules)},indent=2)+"\n")
print(rules,flush=True)
