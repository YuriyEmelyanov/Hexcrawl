"""Find explicit non-regional creator offers. Save native IDs and archive line locators."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sqlite3
import unicodedata

parser=argparse.ArgumentParser()
parser.add_argument("database",type=Path)
parser.add_argument("observed_ids",type=Path)
parser.add_argument("prior_ids",type=Path)
parser.add_argument("output",type=Path)
args=parser.parse_args()

def canonical(value):
    return " ".join(re.sub(r"\b(?:relaunch\w*|cancelled|canceled)\b"," ",unicodedata.normalize("NFC",value.casefold())).split())

scope = re.compile(r"\b(?:rpg\w*|ttrpg\w*|table[ -]?top|role[ -]?play\w*|rule[ -]?books?|role-playing|"
    r"board[ -]?games?|card[ -]?games?|dungeon\w*|dice|miniatures?|fantasy|dnd|d&d|d20|roll20|"
    r"hex\w*|[a-z]+crawl|point[ -]?crawl|map\w*|wilderness|game\w*|scenario\w*|"
    r"playtests?|gm|dm|quests?|zines?|adventures?|worldbuilding|cyberpunk|"
    r"jeu[x]? de r[oô]le|juego[s]? de rol|rollenspiel|"
    r"second campaign|relaunch\w*|cancelled|canceled|compatible|"
    r"or more|bundled with|bonus maps?|stretch goals? includes?|campaign world)\b",re.I)
strong_start = {
 "documentary_film": r"(?:(?:our|my|a|an|the|new|independent|one|feature.length|short)\s+){0,4}documentary (?:film )?(?:about|on|following|exploring|filmed|of|that|which|celebrating|telling)\b",
 "motion_picture_production": r"(?:(?:a|an|the|our|my|independent|low.budget|animated|narrative|comedy|horror|feature.length)\s+){0,5}(?:short film|feature film|feature.length film) (?:about|by|that|tells|which|following|based|exploring|set in|of)\b",
 "recorded_music_release": r"(?:help (?:me|us|them) |we (?:will|want to|are going to|are looking to) |i (?:want to|will) )?(?:(?:funding|fund|recording|record|releasing|release|mix|mixing|pressing|press|mastering|master) (?:and (?:release|record|distribute|mix|master) )?(?:(?:my|our|the|a|an|first|second|debut|new|third|full.length)\s+){0,6}(?:music album|studio album|full.length album|album|music video|song|vinyl record|cd|ep))\b",
 "photobook_specific_subject": r"(?:(?:a|an|the|our|my|new|limited.edition|hardcover)\s+){0,6}(?:photo book|photobook|book of photographs|photography book) (?:documenting|of|about|featuring|following|on|capturing)\b",
 "specific_cookbook": r"(?:(?:a|an|the|our|my|new|first|hardcover|vegan|plant.based|vegetarian|gluten.free)\s+){0,6}(?:cookbook|recipe book) (?:with|featuring|of|for|that|based on|filled with)\b",
 "journalism_or_music": r"(?:(?:a|an|the|our|my|new|first|independent|weekly|monthly|public|local)\s+){0,6}(?:radio station|news podcast|music podcast|news magazine|radio documentary|local newspaper) (?:with|featuring|of|for|that|about|on|in|broadcasting|showcasing)\b",
 "food_service": r"(?:(?:a|an|the|our|my|new|first|mobile|vegan|family.owned|gourmet|organic)\s+){0,7}(?:food truck|coffee shop|cafe|bakery|microbrewery|restaurant) (?:in|on|for|that|with|serving|bringing|specializing|featuring|offering)\b",
}
product_patterns = {
 "brewing or serving a particular drink": (r"brewing kit|coffee grinder|espresso machine|coffee brewer|coffee kettle|coffee filter|brewery|cold brew|tea infuser|tea kettle|coffee roaster|craft beer|fermentation kit",r"brewing|pour over|kettle|extract(?:ion)?|espresso|coffee beans?|grind(?:ing|er)?|ferment\w*|craft beers?|brew coffee|brew beer|lager|carbonat\w*"),
 "specified bag, clothing or accessory": (r"travel backpack|laptop backpack|camera bag|messenger bag|leather backpack|leather wallet|leather bag|wristwatch|automatic watch|wrist watch|sunglasses|wool socks|running shoes|trail shoes|bicycle helmet|snowboard jacket",r"leather|camera gear|laptop|waterproof|water.resistant|skiing|snowboarding|commute|commuting|mechanical movement|sapphire|carry|protect(?:s|ion)?|insulated|moisture|quick.dry|merino|laces|mountain bik\w*"),
 "specified camera or recording accessory": (r"camera rig|camera slider|camera dolly|camera lens|camera stabilizer|lens adaptor|lens adapter|camera strap|camera tripod|microphone stand|microphone mount|camera remote control|audio interface|headphones",r"film(?:ing)?|capture|photograph\w*|record(?:ing)?|footage|shot|camera moves?|lenses|microphone|studio|record audio|videograph\w*|image stabiliz\w*|camera body"),
 "garden growing or watering": (r"grow lights?|plant grow light|raised garden bed|hydroponic planter|watering system|hydroponic system|irrigation controller|planter box|compost bin",r"soil|water your|watering|grow vegetables|plant growth|grow herbs|nutrients?|composting|seedlings?|urban garden|home gardens?|garden beds?"),
 "defined vehicle accessory or personal transport": (r"electric bicycle|electric bike|bike rack|bicycle rack|bike light|bicycle light|electric skateboard|electric scooter|electric motorcycle|tire inflator|motorcycle lift|bike lock",r"cyclist\w*|pedal\w*|commut\w*|rides?|riders?|helmet|lock your|battery|electric motor|tire pressure|bicycle frame"),
 "dedicated electronic connection or power product": (r"usb.c charger|wireless charger|charging dock|phone charger|power bank|usb hub|portable battery|usb charger|charging cable|usb.c cable|charging station|solar charger|solar panel",r"charg\w*|usb.c|power output|iphone|android|wall outlet|power bank|ports?|lithium|off.grid|portable power"),
 "device with specific home or kitchen use": (r"shower head|vacuum cleaner|kitchen scale|range hood|faucet filter|washing machine|water filter|air purifier|drawer organizer|spice rack|wood fired oven|pizza oven|chef knife|kitchen knife|knife sharpener|standing desk",r"cook\w*|bake\w*|kitchen|household|furniture|vegetabl\w*|countertop|blade|filtrat\w*|purif\w*|appliance|shower|workspace|sit or stand|dust|suction|ventila\w*"),
 "specific sporting equipment": (r"surfboard|paddleboard|fishing rods?|fishing reels?|snowboard bindings?|golf putter|golf club|tennis racket|cricket bat|rowing machine|weights bench|treadmill|camping stove|camping tent|camping hammock",r"fish(?:ing|ermen)?|casting|reel|club face|golfers?|putting|playing tennis|surfers?|snowboard\w*|rowing|workouts?|exercis\w*|firewood|campers?|camping|outdoors|backpack\w*"),
 "specific animal-care product": (r"dog leash|dog harness|cat litter box|pet feeder|dog collar|dog bed|chicken coop|dog treats",r"dog\w*|cat\w*|pets?|chickens?|treats|automatic feeding|walk(?:s|ing)?"),
 "specified subscription or retail tools": (r"appointment scheduling|invoicing software|restaurant reservations?|food delivery app|laundry service|business accounting|payroll software|grocery delivery",r"appointments?|restaurants?|table bookings?|calendar|scheduling|invoices?|delivery|laundry|accounting|business expenses|track costs|payroll|employees?"),
}
hard={k:re.compile(r"^\W*(?:"+v+r")",re.I) for k,v in strong_start.items()}
products={k:tuple(re.compile(r"\b(?:"+x+r")\b",re.I) for x in v) for k,v in product_patterns.items()}
obs=set(json.loads(args.observed_ids.read_text()));credit=set(json.loads(args.prior_ids.read_text()))
d=sqlite3.connect(args.database)
data={};aliases=defaultdict(set);launches=defaultdict(set);routes=defaultdict(set);title_aliases=defaultdict(set)
tally=Counter()
for native,launched,state,route,source,line,title,pitch,ptitle,ppitch,creator,category in d.execute("select * from listing"):
    route=route.casefold()
    aliases[route].add(native)
    title_aliases[(creator,canonical(title))].add(native)
    if native in credit or native not in obs:
        tally["credited_or_outside_named_population_source_rows"]+=1
        continue
    launches[native].add(launched);routes[native].add(route)
    rec=data.setdefault(native,{"block":False,"variants":[]})
    fields=(title,pitch,ptitle or "",ppitch or "")
    if any(scope.search(v or "") for v in fields) or "/relaunch" in route:
        rec["block"]=True
    if not title or len(pitch.strip())<28 or not creator:
        continue
    signatures=[]
    for rule,key in hard.items():
        if m:=key.match(pitch.strip()):
            # The phrase after the declared format must say what it concerns.
            if len(re.findall(r"\b\w{3,}\b",pitch.strip()[m.end():]))>=3:
                signatures.append((rule,m.group(),"explicit_primary_pitch"))
    for rule,(obj,function) in products.items():
        if (m:=obj.search(title)) and (u:=function.search(pitch)):
            signatures.append((rule,m.group()+" | "+u.group(),"title_and_pitch"))
    if not signatures:
        continue
    rec["variants"].append({"native_id":native,"launch_utc":datetime.fromtimestamp(launched,timezone.utc).isoformat(),
       "launch_state":state,"canonical_url":"https://www.kickstarter.com/projects/"+route,
       "source_archive":source,"source_line":line,"author_title":title,
       "author_pitch":pitch,"source_category_for_context":category,"matched_rules":signatures,"creator_id":creator})
tally["unmatched_unique_native_ids_before_scope"]=len(data)
with args.output.open("w") as out:
    for native,item in data.items():
        if item["block"]:
            tally["potential_mixed_scope_or_alias"]+=1;continue
        if not item["variants"]:
            tally["insufficient_concrete_offer"]+=1;continue
        if len(launches[native])!=1 or len(routes[native])!=1:
            tally["native_identity_conflict"]+=1;continue
        best=min(item["variants"],key=lambda r:(len(r["matched_rules"])!=1,r["source_archive"],r["source_line"]))
        path=best["canonical_url"].split("/projects/",1)[1]
        if len(aliases[path])!=1 or len(title_aliases[(best["creator_id"],canonical(best["author_title"]))])!=1:
            tally["cross_id_alias"]+=1;continue
        # The candidate is never counted until the historical credit closure is verified.
        best["status"]="candidate_awaiting_historical_credit_closure"
        tally["explicit_offer_candidates"]+=1
        tally["proposed_year_"+best["launch_utc"][:4]]+=1
        print(json.dumps(best,ensure_ascii=False),file=out)
print(json.dumps(tally,indent=2,sort_keys=True))
