"""Credit identifiable Kickstarter offers with a concrete independently worded operation."""

from collections import Counter, defaultdict
from datetime import datetime
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

from positive_scope_formats import norm, words

BOUNDARY = words(
    r"rpg[s]?|role[ -]?play\w*|table[ -]?top|dungeons?|dnd|d&d|jdr|trpg|"
    r"hex\w*|hexcrawl\w*|point.?crawl|wilderness exploration|world.?build\w*|"
    r"map editor|map generator|maps? and rules|rulebook|campaign setting|"
    r"choose your own adventure|interactive (?:book|story|comic|film)|"
    r"video game|board game|card game|miniatures?|playtest\w*|"
    r"jeu[x]? (?:de r[oô]le|de plateau|de cartes)|juego[s]? de rol|rollenspiel|"
    r"relaunch\w*|second kickstarter|our previous (?:kickstarter|campaign)|"
    r"stretch goals? (?:include|add)|this includes? an? (?:adventure|setting|game)"
)
MIXED = words(r"also (?:fund|produce|make|include|launch)|together with (?:our|the|a) new|entire catalogue|all our products|surprise bundle|mystery item")
OFFERS = [
    ("Actual housing or candidate advertising service",r"real estate (?:listings?|classifi\w+)|apartment finders?|roommate matching|house hunting platforms?|find rentals",
     r"listing properties|rental listings?|monthly rent|finding a roommate|landlords?|buyers and sellers|list their apartments|roommate profiles?|available properties"),
    ("Actual employment service",r"job search apps?|online job boards?|employment platforms?|recruitment websites?|career networking apps?|freelance marketplaces?|job search websites?",
     r"post jobs?|apply for jobs?|post (?:openings|vacancies)|job seekers?|employers?|candidate talent|review resumes?|connect freelancers? with|interview candidates?"),
    ("Actual restaurant or club booking",r"booking (?:websites?|platforms?|services?|apps?)|restaurant reservation system|hotel booking app",
     r"book (?:a table|your table|hotel rooms?|accommodation|tennis courts?)|reservations at (?:restaurants?|hotels?)|restaurant reservations?|search hotel prices"),
    ("Household animal health or location assistance",r"pet recovery (?:tags?|service)|cat trackers?|dog gps trackers?|lost pet (?:app|website)|dog identification tags?",
     r"lost (?:cats?|dogs?|pets?)|gps (?:tracking|locator)|dog collar|pet owner alert|lost pet alerts?|return your pet|notify (?:the )?owner"),
    ("Actual schools, clinic or animal-care building programme",r"animal shelters?|dog kennels?|school (?:roof|classroom|play yard)|community (?:greenhouse|garden)|veterinary clinics?",
     r"build (?:a|our|the|new)|renovat\w*|food for the animals|repair (?:a|our|the)|plant new crops|adopt (?:cats|dogs)|rehabilitate (?:cats|dogs)|animal welfare"),
    ("Postal and shipment services",r"shipping (?:apps?|software|service)|postal tracking|delivery marketplaces?|parcel (?:shipping|delivery|forwarding)",
     r"ship (?:your|their) packages?|courier (?:drivers?|services?)|track (?:your |their )?packages?|parcel (?:rates?|labels?)|calculate (?:postage|shipping)|forward and deliver"),
    ("Independent school reading literacy device or book",r"alphabet books?|letter tracing|handwriting workbooks?|learn to read|braille alphabet|literacy apps?",
     r"phonics|trace letters|writing letters|handwriting practice|learning the letters|letter sounds?|large print|sight words?|teach\w* children.{0,30}(?:to read|alphabet)"),
    ("Specific computer hardware for household data",r"small business servers?|backup drives?|usb storage|storage enclosures?|hard drive enclosures?|wireless storage",
     r"back up (?:your|their) files|hard disks?|solid.state drives?|data transfer rates?|usb 3(?:\.0)?|sync your files|backing up|connect hard drives?|encrypted backup"),
    ("Tools for an existing browser task",r"browser extensions?|chrome extensions?|firefox extensions?|safari extensions?|web browser plugins?",
     r"block ads|tracking cookies|save tabs|speed reading|text to speech|screenshot of|pdf viewer|extract text|identify fonts?|bookmark manager"),
    ("Device or app for recorded audiobooks and playback",r"apps? for audiobooks?|audiobooks?|audiobook (?:apps?|players?|bookmarks?)|podcast players?|internet radio receivers?",
     r"resume (?:playback|from your last)|sync(?:ing|hroni\w*) .{0,31}bookmarks?|audio playback|find your place|playback speed|listen to stations?|listen to local stations?"),
    ("Actual readers' database or scholarly reference",r"(?:book|article|citation) database|bibliographic database|library catalog\w*|research bookmark(?:s|er)?",
     r"literature review|archival documents?|citation management|published titles|bibliographies|library (?:items|records)|journal articles|isbn"),
    ("Actual vehicle search, repair or servicing",r"automotive (?:catalogue|marketplace)|car sales websites?|car maintenance apps?|auto repair shops?|car diagnostic apps?",
     r"repair (?:shops?|cars?|vehicles?)|find (?:the )?(?:best )?(?:car|vehicles?)|vehicle recalls?|dealerships?|check engine light|service reminders?|vehicle inventory"),
    ("Physical e-reader and display accessories",r"kindle (?:cases?|stands?|covers?)|ipad holders?|tablet mounts?|tablet stands?|tablet charging stations?",
     r"hold(?:s|ing)? your (?:device|tablet|ipad)|magnetic attachment|rotate (?:the |your )?tablet|angle adjustment|tablet screen|stand (?:for|up)|handheld reading"),
    ("Physical art production hardware", r"photo printers?|photography turntables?|light boxes?|ink pens?|fountain pens?|screen printing presses?|linocut kits?",
     r"large format prints?|color calibration|ink cartridges?|ink flow|replaceable nib|carve designs|plate printing|screen print(?:s|ing)?|print onto|pressure sensitivity"),
    ("Physical garden tool for a particular operation", r"pruning shears?|pruning scissors?|leaf blowers?|leaf rakes?|weed pullers?|garden forks?|seeding trays?",
     r"trim branches|cut(?:s|ting)? branches|collect leaves?|plant seeds|root trimming|pull up weeds|weeding|stainless steel blades?|removes? weeds|soil compaction"),
    ("Physical timer, meter or consumer controls",r"electricity usage monitors?|power meters?|energy monitors?|smart thermostats?|thermostat controllers?|heater timers?",
     r"temperature set point|lower energy bills?|heating and cooling|monitor electricity|electricity consumption|weather compensation|reduc(?:es|e) energy use|hours of power"),
    ("Physical crafted printed stationery",r"perpetual calendars?|circular calendars?|wall planners?|daily planners?|weekly planners?|desk organizers?",
     r"daily appointments|printed on (?:wood|paper)|page layout|magnetic backing|months of the year|planning your week|binder rings?|binding system|manage your time|blank notes?"),
    ("Physical kitchen tool with an explicit use",r"knife sharpeners?|bread slicers?|vegetable slicers?|salad spinners?|measuring cups?|can openers?|cheese graters?|food choppers?",
     r"sharp edge|sharpen your knives|slice bread|slicing thickness|cutting blade|food prep|grate cheese|opens? cans?|stainless steel blades?|nested cups?|cooking measurements"),
    ("Physical heating or cooling kitchen appliance",r"rice cookers?|air fryers?|countertop ovens?|bread machines?|frozen dessert makers?|ice.[ -]?cream makers?|soup makers?",
     r"temperature control|fry food|boil rice|make ice cream|bake bread|cold mix|homemade ice cream|cooks? meals?|cook soup|dishwasher safe"),
    ("Physical drink lid, appliance or accessory",r"drink coasters?|stainless steel straws?|reusable straws?|glass straws?|coffee filters?|tea kettles?|portable blenders?",
     r"protects? surfaces?|steam|boiling water|drinkware|hot beverages?|cleans? easily|drink through|filters? coffee|brew coffee|make smoothies?|blending fruit"),
    ("Physical packing for the preservation of food",r"vacuum sealers?|lunch boxes?|lunch storage|bento boxes?|produce bags?|food wraps?|bread boxes?",
     r"keep (?:your )?food fresh|replaces? plastic wrap|food.safe|leak.proof|preserve food|freezer storage|portion control|preserves? bread|pack lunch"),
    ("Physical dryer or clothes accessory",r"clothes lines?|portable dryers?|ironing boards?|steam irons?|shoe dryers?|shirt stays?|clothes steamers?",
     r"dries? clothes|removes? wrinkles|garment care|irons? clothes|dry your shoes|wrinkle.free|crease.free|heat and steam|hang(?:s|ing)? wet"),
    ("Physical repair, sanding and woodworking",r"drill bits?|driver bits?|router guides?|wood finishes?|wood stains?|sanding blocks?|laser levels?|measuring squares?",
     r"cutting wood|drill(?:s|ing)? holes|level surface|fine sanding|measur\w* angles|cut angles|finished wood|drill depth|surface protection|sand wood"),
    ("Physical home sanitary installation",r"faucet adaptors?|shower filters?|sink drains?|water filters?|water heaters?|toilet accessories?|bathroom vents?",
     r"bathroom sink|your shower|tap water|water pressure|gallons per minute|purif(?:y|ies|ying) water|replaceable filter|hot water|air ventilation|soap scum"),
    ("Physical dispenser or organizer for retail",r"footwear racks?|display shelves?|countertop organizers?|soap dispensers?|paper towel holders?|floor stands?",
     r"liquid soap|refillable |holds? paper towels|store shoes|mount(?:s|ed)? to (?:the|a) wall|merchandise display|retail establishments"),
    ("Physical control or storage equipment for real cycling",r"bike trailers?|bicycle cargo trailers?|bike lock mounts?|disc brake pads?|bicycle fenders?|bike fenders?|portable bike pumps?",
     r"bicycles?|road spray|mud guard|wheel clearance|bike tires?|tire valves?|chain lock|thru axle|braking performance|water spray|haul cargo"),
    ("Physical photography accessory and compatibility",r"lens adapters?|lens cases?|camera tripods?|phone tripods?|photography reflectors?|wide.angle lens(?:es)?|camera lens hoods?",
     r"capture photos|your (?:camera|dslr)|camera mounts?|fits (?:the |a |canon |nikon )?lens|camera lenses|mounting thread|prevents? glare|lens flare|camera body"),
    ("Textile specialty product",r"merino socks?|wool socks?|bamboo underwear|cotton underwear|work aprons?|compression socks?|reusable pads?|maternity clothes",
     r"natural fibers?|merino wool|breathable fabric|washable|protective apron|moisture wicking|sweat.wicking|sweat|organic cotton|compression levels?|body support"),
    ("Physical adapted sports device",r"adaptive bicycles?|adult tricycles?|wheelchair attachments?|gait trainers?|mobility aids?|wheelchair ramps?",
     r"riders? with disabilities|wheelchair users?|mobility impairments?|adaptive athletes?|rehabilitation|walk independently|accessible entrance|wheelchair access"),
    ("Physical running equipment for athletes",r"running belts?|running shorts?|running vests?|hydration belts?|distance running shoes?|trail running bags?",
     r"carry your phone|carrying fluids?|race day|long distance runners?|keys and phones?|running on trails?|gel pockets?|hydration flasks?|reflective fabric"),
    ("Physical water sports equipment with adaptation",r"surfboards?|hydrofoil boards?|wakeboards?|paddleboards?|fishing kayaks?",
     r"ride waves|ride the waves|catch waves|paddle strokes?|carry rods?|water conditions|board (?:fins?|leash)|surfboard fins?|surfing more|waves faster"),
    ("Actual ambient audio playback hardware",r"portable (?:stereo|loudspeaker)s?|sound bars?|soundbars?|car speakers?|portable record players?|vinyl players?",
     r"bluetooth audio|recorded audio|music playback|audio cables?|bass response|headphone jack|phono input|audio system|music collection"),
    ("Physical lighting fixture or home installation",r"pendant lamps?|pendant lights?|desk lamps?|led reading lights?|under.cabinet lights?|night lights?",
     r"lighting patterns?|warm light|ambient light|light your (?:desk|home)|light intensity|bulb sockets?|light output|lumens?|color temperature|dimming levels?"),
    ("Physical fastener or luggage fixture",r"luggage scales?|travel locks?|coat hooks?|luggage straps?|door hooks?|garment racks?",
     r"weight limits?|suitcase weight|lock your luggage|carry bags?|organize your closet|suspends? coats|hanging coats|clothing neatly|wardrobe|over your door"),
    ("Physical bicycle and automotive personal safety",r"car seats?|car seat protectors?|car mirrors?|dashboard mounts?|baby car seat(?: accessories)?|reflective armbands?",
     r"protect your children|fits your car|car interior|rear visibility|vehicle seat|car seating|rear.view mirror|reflective material|safe at night|seat belt"),
    ("Real farm animal or bird infrastructure",r"chicken coops?|bee hives?|beehives?|bird feeders?|bird houses?|poultry feeders?",
     r"raising chickens|lay eggs|nesting birds|keep bees|raise bees|feed birds|bird seeds?|attract birds|fresh eggs|hen hous\w*|honeycomb"),
    ("Physical vehicle items for storage or cleanup",r"car trash bags?|truck bed organizers?|car boot organizers?|trunk organizers?|seatback organizers?|luggage containers?",
     r"keeps? your car clean|trunk space|fits in your trunk|holds your groceries|vehicle storage|back seat|car upholstery|fits? neatly|carry groceries"),
    ("One-way real training in applied skills",r"(?:excel|python|html|java|ruby|javascript|php) (?:programming )?(?:course|training|workbooks?)|training for electricians|welding course",
     r"step.by.step|teach(?:es|ing)? (?:you|students)|learning how to|video lessons?|exercise files?|practical tutorials?|programming projects?|certified electricians?"),
    ("Actual software monitoring or administration",r"real[ -]?time monitoring service|website monitoring service|server monitoring|uptime monitor\w*|performance monitors?|log monitoring|dns monitoring",
     r"websites? (?:go|going|is|are) down|website, app, or api down|server (?:goes|going|is) down|uptime alerts?|downtime alerts?|check status|check website availability|monitor your server|error monitoring"),
    ("Actual household, personal or event childcare",r"baby monitors?|childcare app|babysitt\w* app|baby bottle warmers?|baby slings?|diaper bags?",
     r"watch your (?:baby|child)|nanny|schedule a sitter|parents and babysitters|change diapers|cloth diapers?|childcare providers?|baby food|heats bottles?|room temperature"),
    ("Actual local volunteering organisation",r"volunteer marketplaces?|volunteer matching|community volunteering|neighbourhood (?:volunteer|charity) app",
     r"find volunteer opportunities|local charities|help local residents|register as a volunteer|volunteer profiles?|match volunteers|schedules? volunteers"),
    ("General purpose social networking service",r"social networking (?:site|apps?|services?)|social media (?:sites?|apps?|services?|platforms?)|social network for",
     r"share your interests|connect with (?:friends|new people)|send messages|create a profile|network with|sharing|post (?:photos|comments)|select who sees|social groups|chat room|make new friends|share photos|stay in touch"),
    ("Actual food receipt or restaurant review",r"restaurant guide|(?:restaurant|food) (?:review|recommendation) app|recipes? website|app for recipes|food blog|website for cooks",
     r"places to eat|recipes|test kitchen|favorite meals|restaurant ratings|new restaurants|upload recipes|sharing recipes|find restaurants|menu choices|food recommendations|share your cooking"),
    ("Actual coffee or alcohol production",r"coffee (?:roast\w*|shop)|winery|craft beer|beer brewing|brewery|distill\w* spirits",
     r"coffee bean|ground coffee|brew (?:beer|coffee)|roast(?:ed|ing) (?:coffee|beans)|craft beer|taproom|drink recipes|craft breweries|fermentation|bottles of wine|vintage wines"),
    ("Named physical expedition or real sports attendance",r"field trip|trip to (?:new york|london|france|japan|africa|washington)|cycling trip|ski trip|school trip|travel costs?|race costs?|trips? abroad|hiking group",
     r"airfare|plane tickets|round.trip flights?|transport costs?|lodging|hotel rooms?|accommodation|food and fuel|travel expenses|registration fees|tournament|stay overnight"),
    ("School or community physical gardening",r"olive oil orchard|olive farm|native plant nursery|community gardening|urban farm|neighborhood garden|food forest|urban agriculture",
     r"plant [0-9]+ to [0-9]+ acres|grow food|plant trees?|provide fresh produce|garden plots|planting season|orchard irrigation|sowing|planting beds?|maintain the land|harvesting"),
    ("Recorded single or music production support", r"music recording|music album|music single|christmas album|first full length album|next record|cover album|new single|new song|acoustic ep",
     r"studio time|pay the band|mix or master|arrange songs|original songs|write and record|press vinyl|physical copies|mastering fees|digital downloads?|release our album|record with|vocal tracks"),
    ("Actual print for nonfiction or authored prose",r"novel|book of poems|book of poetry|children.s book|photo book|photobook|family memoir|therapeutic workbook|gardening guide|cycling guide|book of short stories",
     r"paperback|hardback|hardcover|printed copies|printing and binding|publishing costs|print and distribute|manuscript editing|text is finished|signed copy|photographs from|stories about|authors? and illustrators"),
    ("Live stage or planned exhibition",r"stage show|stage production|live stage|gallery exhibit|photo installation|theatre show|theater show|art exhibition|community theater|our new show",
     r"booked a venue|to perform|costumes|show out of the studio|debut performance|set design|live audiences|at the theatre|at the theater|live performance|at the festival|opening exhibition|art gallery"),
    ("Physical reform or public nonprofit event",r"public park|local shelter|senior center|old barn|historical barn|public library|community radio|community center|neighborhood centre",
     r"restore (?:the|our)|renovation|replace the roof|save the barn|space for local artists|repair a broken|community meetings|serve the neighborhood|broadcasting equipment|studio microphones"),
    ("Actual visual touring cinema and postproduction",r"film production|music video|short film|new film|new movie|filming my first|touring cinema|screening tour",
     r"shooting fees|shoot my (?:project|film)|pay for (?:the |our )?(?:actors?|cast|director|camera)|cinema screenings?|film festival|shoot on location|rent a camera|hire actors?|produce a documentary|rent (?:shooting|filming) equipment"),
    ("Actual web video or photo blog publication",r"web\s*serie\w*|web series|video series|video podcast|photo blog|travel vlog|online magazine|online media outlet",
     r"episode|record and broadcast|publish weekly|edit video|streaming episodes|podcasting equipment|shoot on location|video interviews|photography tips|editorial team"),
    ("Printed conventional Christian or literary monthly",r"christian magazines?|quarterly magazine|literary journal|print newsletter|periodicals?|monthly magazines?",
     r"mailing list|annual subscription|writing submissions|editorial staff|issue per month|printed issues|author interviews|ship each issue|newspaper printers?|physical distribution"),
    ("Physical football or team sport affiliation",r"football team|baseball club|youth soccer|high school football|basketball program|hockey team|youth rugby",
     r"team uniforms?|travel to tournaments?|new pitches|match fees|buy equipment|players need|enter the league|playing football|playing basketball|participate in the tournament|team jerseys"),
    ("Specific portable device, stand or optical feature",r"ipad stands?|smartphone cases?|phone mounts?|iphone lens|smartphone cases?|smartphone stands?|wireless charging pads?|screen protectors?",
     r"fits your (?:phone|ipad|tablet)|holds? (?:the|your) (?:phone|tablet|ipad)|adhesive|charging port|stand at the intersection|keeps your hands free|magnetic ring|drop protection|impact resistant|scratch resistant"),
    ("Real apparel for a named purpose or material",r"cycling clothes|tennis shoes|children.s clothing|kids clothes|wool sweaters?|silk scarves?|cotton shirts?|reusable grocery bags?|cotton T.shirts?",
     r"knit\w*|woven|handmade|organic cotton|natural fibers?|made in america|sew\w*|hand stitching|can carry shopping|washable|choice of colors|matte finish"),
    ("Physical prosthetic or assistive equipment",r"assistive communication app|portable wheelchair ramp|hand controls for cars|walking sticks?|blind cane|prosth\w+|hearing aids?",
     r"visually impaired|wheelchair commuters?|wheelchair access|difficult terrain|disabled children|physical rehabilit\w*|assist\w* walking|low vision|speech synthesis|text to speech|hearing loss"),
    ("Ordinary printed photo material",r"book of photographs|photo collection|black.and.white photographs|printed photographs|photography calendar|photo calendars?|photography exhibition",
     r"photo paper|holding prints|prints for sale|printing costs|photographs (?:taken|from)|paper quality|shooting pictures|print run|postage|limited edition|gallery"),
    ("Actual mail or podcast offering for named readership",r"news podcast|podcast to|podcast about|new podcast|subscribe to our newsletter|email newsletter|audio newsletters?|podcast equipment",
     r"produce episodes|recording gear|purchase equipment|new episodes|guest interview|record sound|streaming on|share the news|podcast apps?|hear people|studio time"),
    ("Actual booking or dog care service",r"dog grooming|dog daycare|dog kennels?|pet sitting|dog walking (?:apps?|services?)|grooming van|open (?:a|our) pet store",
     r"animal owners|mobile service|your pets|pet owners|grooming table|wash your dog|caring for dogs|dog sitters|washroom|dog washing"),
    ("Actual bicycle craft with a specific part",r"bicycle pedal|bicycle frames?|bike pedal|interchangeable safety rubber cover|bike seat|handlebar mounts?|bike computer",
     r"greater security|more grip|greater grip|adjustable brake|handlebars|pedal pins|power output|safety rubber cover|bike stem|comfortable saddle|cycling"),
    ("Actual bilingual children's book or learning package",r"basic chinese|chinese characters|teaching chinese|learn spanish|learn to speak french|spanish pronunciation|bilingual book",
      r"building blocks|vocab\w*|languages?|character strokes|sentence practice|translations?|sound patterns|audio exercises|beginner instruction"),
    ("Actual homemade food manufacture with stated preparation",r"cake makers?|vegan cheesecakes?|homemade salsa|homemade hot sauce|homemade sweets?|home made ice cream|pasta kits?|cookie kits?",
     r"family recipe|baked by hand|handmade batch|ingredients|make baked goods|fresh pasta|cooking instructions|spice mix|sample pack|jar|delivered frozen"),
]
rules=[(label,words(obj),words(operation)) for label,obj,operation in OFFERS]

def proof(title,pitch):
    text=norm(" ".join((title,pitch)))
    result=[]
    for label, obj, operation in rules:
        named=obj.search(text)
        if named and (use:=operation.search(pitch)):
            result.append((label,named.group(),use.group()))
    return result[0] if len(result)==1 else None

target, *frames=map(Path,sys.argv[1:])
cache=json.load(gzip.open(target/"prior-replay-cache.json.gz","rt"))
known={int(year):set(map(str,ids)) for year,ids in cache["named_population"].items()}
credited={str(n) for k,n in cache["native_keys"] if k=="Kickstarter"}
credited.update(map(str,json.load(gzip.open(target/"legacy-credited-native.json.gz","rt"))))

eligible=defaultdict(list)
excluded=set()
audits={}
for frame in frames:
    counts=Counter()
    for pos,row in enumerate(map(json.loads,frame.open()),1):
        key=str(row.get("native_id") or "")
        if key in credited or not key or not row.get("canonical_url") or not row.get("launch_utc"):
            continue
        launch=datetime.fromisoformat(row["launch_utc"].replace("Z","+00:00"))
        if not (2010<=launch.year<=2018) or key not in known.get(launch.year,set()):
            continue
        title=norm(row.get("title",""))
        pitch=norm(row.get("pitch",""))
        if len(pitch)<27:
            continue
        alternate=[norm(t) for t in (row.get("alternate_offer_texts") or []) if isinstance(t,str)]
        context=" ".join((title,pitch,norm(row.get("profile_blurb") or ""),*alternate))
        counts["usable_rows"]+=1
        if BOUNDARY.search(context) or MIXED.search(context):
            excluded.add(key)
            continue
        record=proof(title,pitch)
        eligible[key].append((frame,pos,row,launch,record))
        if record:
            counts["candidate_rows"]+=1
    with frame.open("rb") as stream:
        audits[str(frame)]={"sha256":file_digest(stream,"sha256").hexdigest(),"counts":dict(counts)}
manual_holds={
    "1407981613":"Pitch establishes a topic, but the pledged output format still needs independent evidence.",
    "483727877":"The video channel is clear, but this pitch alone does not bound the new funded offer.",
    "102682359":"The new project's deliverable needs primary detail beyond a comparison to analogous products.",
    "124561546":"The pitch identifies a tablet stand, but the apparent operation witness is a phrase rather than an explicit function.",
    "428818221":"Same brand and identical pitch as another native launch; verify separate campaign identity or an alias.",
    "437653389":"Same brand and identical pitch as another native launch; verify separate campaign identity or an alias.",
    "1933095472":"The funded purpose appears to be educational travel, but the matched rule is for producing a language learning package.",
    "1799600632":"Venue explicitly sells tabletop games, so exact funded rewards need a primary review."
}
decisions=[]
verified_holds=[]
blocked=Counter()
for native,copies in eligible.items():
    exact=[item for item in copies if item[-1]]
    if not exact:
        continue
    if native in excluded:
        blocked["boundary_or_conflict"]+=1
        continue
    if len({item[3] for item in copies})!=1 or len({urlsplit(item[2]["canonical_url"]).path.rstrip("/").split("/")[-1] for item in copies})!=1:
        blocked["unresolved_launch_or_slug_alias"]+=1
        continue
    if len({item[-1][0] for item in exact})!=1:
        blocked["conflicting_explicit_outputs"]+=1
        continue
    frame,index,selected,_,evidence=exact[0]
    label, item, operation=evidence
    native_fields={k:selected[k] for k in ("platform","native_id","canonical_url","launch_utc","title","category") if k in selected}
    locators={k:selected[k] for k in ("archive_member","source_csv_line","source_capture","source_line","source_row_in_line",
                 "original_row_collection") if k in selected}
    if not locators:
        continue
    if native in manual_holds:
        verified_holds.append({**native_fields,**locators,
            "reason":manual_holds[native],"retained_input":str(frame),"retained_input_row":index,
            "scope_evidence":{"product":item,"operation":operation,"archived_offer":selected["pitch"]}})
        blocked["original_offer_or_alias_review_required"]+=1
        continue
    decisions.append({**native_fields,**locators,"retained_input":str(frame),"retained_input_row":index,
                      "source_url":selected["canonical_url"],"subtype":label,"rule":"archived_authored_specific_output_and_operation",
                      "verdict":"excluded","scope_evidence":{"product":item,"operation":operation,"archived_offer":selected["pitch"]}})
with (target/"stocked-bounded-practical-decisions.ndjson").open("w") as stream:
    for row in decisions:
        print(json.dumps(row,ensure_ascii=False),file=stream)
with gzip.open(target/"stocked-authored-operation-holds-00000.ndjson.gz","wt") as stream:
    for row in verified_holds:
        print(json.dumps(row,ensure_ascii=False),file=stream)
(target/"stocked-bounded-practical-audit.json").write_text(json.dumps({
    "frames":audits,"distinct_known_uncredited_usable_ids":len(set(eligible)|excluded),
    "years":[2010,2018],"accepted":len(decisions),"held_inputs":blocked,
    "record_counts":dict(Counter(r["subtype"] for r in decisions)),
},ensure_ascii=False,indent=2)+"\n")
print(len(decisions),dict(blocked))
