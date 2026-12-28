"""Recognize financed real-world activity from independent phrasing in original archived pitches."""
import gzip
import json
from collections import Counter, defaultdict
from datetime import datetime
from hashlib import file_digest
from pathlib import Path
import random
import re
import sys
import unicodedata
from urllib.parse import urlsplit

from reconcile import replay
from inventory_retained_creator_stories import known_inventory


def words(pattern):
    return re.compile(r"\b(?:" + pattern + r")\b", re.I)


def clean(value):
    return " ".join(unicodedata.normalize("NFKC", value or "").replace("’", "'").casefold().split())


RISK = words(r"hex\w*|point.?crawl|table.?top|role.?play\w*|games?|gaming|gamer|dnd|d&d|d20|tt?rpgs?|"
             r"shadowdark|osr|pathfinder|fate core|gurps|maps?|cartograph\w*|terrain|"
             r"dungeons?|world.?build\w*|scenario\w*|quest\w*|adventure module|"
             r"miniatures?|dice|rulebooks?|playing cards?|tarot|oracle cards?|interactive|"
             r"virtual reality|augmented reality|kickstarter relaunch|previous campaign|reprint\w*|relaunch\w*|"
             r"juegos? de rol|jeu de role|jeu de rôle|rollenspiel|jdr|tcg|l[ae]rp|adventure books?|"
             r"(?:2nd|second|new) edition|sequel|reimagined|accessible via app|companion app")

# Each tuple gives a project deliverable, an independent description of its
# actual material/use/venue, and the compatible source category. A vague label
# or a category alone never produces a verdict.
FAMILIES = [
 ("audio_listening",r"headphone amplifiers?|earbuds?|earphones?|in.ear monitors?|headphones?|wearable speakers?|loudspeakers?",r"sound quality|audio quality|listen(?:er|ing)?s?|\baudio\b|stereo|bluetooth|wireless|hi.?fi|bass|speakers?|noise cancel\w*|soundstage|earcups?|wireless charging",r"technology|design|music"),
 ("instrument_interface",r"midi controllers?|midi keyboards?|drum machines?|drumsticks?|electric guitars?|guitar pedals?|guitar straps?|guitar stands?|guitar pickups?|saxophone mouthpieces?|guitar bridges?|piano pedals?",r"musicians?|instrument\w*|tone|sound|music|strings?|performance|studio|recording|notes?|amplifier|synth|tuning",r"technology|design|music|crafts"),
 ("photo_equipment",r"camera stabilizers?|camera gimbals?|camera straps?|camera mounts?|camera bags?|camera backpack|tripod heads?|monopods?|lens adapters?|camera lenses|timelapse controllers?|selfie sticks?",r"camera|lens|photography|film\w*|record\w*|shoot\w*|exposure|dslr|video|camera gear|stabili\w*|lighting|action camera",r"technology|design|photography|film"),
 ("non_living_room_furniture",r"standing desks?|sit.stand desks?|desk converters?|standing desk converters?|monitor arms?|monitor stands?|laptop stands?|study desks?|office chairs?|desk lamps?|task lights?|shelving units?",r"ergonomic|adjustable|height|workspace|home office|posture|support|lumens|usb|surface|wood|sustainable|storage|fold\w*|mount\w*|standing",r"technology|design|crafts|art"),
 ("cosmetics",r"facial cleansers?|facial serum|lip balm|beard oil|hair pomade|perfumes?|scented candles?|bath bombs?|shaving soap|skin care line|skincare line|makeup brushes?|nail polish",r"fragrance|scent\w*|organic|natural|vegan|ingredients?|essential oils?|hydrate|clean\w*|skin|hand\w*|small.batch|wax|oil|cruelty.free|moistur\w*",r"fashion|crafts|design|health|art"),
 ("assistive_care",r"wheelchairs?|hearing aids?|adjustable crutches|walking canes?|walking frames?|walker for|mobility scooters?|orthopedic insoles?",r"mobility|accessible|lightweight|wheel\w*|handle|comfort|support|portable|disabilit\w*|walk\w*|balance|fold\w*|voices?|sound",r"technology|design"),
 ("real_kitchen",r"pizza ovens?|cast.iron skillets?|cast.iron pans?|food dehydrators?|potato peelers?|kitchen scales?|knife sharpeners?|chef.s knives|kitchen knives|bread makers?|rice cookers?|sous.vide cookers?|coffee kettles?|tea infusers?|travel mugs?|wine aerators?|wine openers?",r"kitchen|cooking|knife|blade|heat|wood|steel|brew\w*|tea leaves|temperature|ingredients|bpa|grind\w*|dishwasher|clean\w*|ceramic|ergonomic|magnet\w*",r"food|design|technology|crafts"),
 ("animal_care",r"dog collars?|dog leashes?|dog harness(?:es)?|pet feeders?|litter boxes?|dog bowls?|dog treats?|cat scratchers?|cat toys?|aquarium lights?|bird feeders?|dog beds?|pet carriers?|dog jackets?",r"dog|dogs|cat|cats|pets?|pups?|puppies|feed\w*|water|fabric|comfort|safe\w*|walk\w*|clean\w*|wholesome",r"technology|design|food|crafts|fashion"),
 ("horticulture",r"seed banks?|hydroponic gardens?|indoor gardens?|grow lights?|self.watering planters?|greenhouse kits?|worm farms?|beehives?|compost bins?|drip irrigation kits?",r"soil|plant\w*|seed\w*|garden\w*|nutrients?|pollinat\w*|grow\w*|watering|compost\w*|light|root\w*|organic|greenhouse|vegetable\w*",r"technology|design|food|crafts"),
 ("civic_real_world_facility",r"community garden|community bakery|community pantry|street library|makerspace workshop|art studio|local bookstore|coffee roastery|rehearsal space|pottery studio|brewing facility|neighborhood cafe",r"opening|renovat\w*|rent|lease|equipment|neighbou?rhood|resident\w*|community|customers?|local|town|city|venue|build\w*|open\w*|public",r"art|crafts|food|theater|publishing|community|music|design"),
 ("cycling_road",r"bike trailer|bike lock|bicycle lock|bike baskets?|bicycle baskets?|bicycle pump|bike pump|bike lights?|cycling helmets?|bike helmets?|bike repair stand|saddle bag|bike racks?",r"rid\w*|street|commut\w*|bike|bicycle|rider\w*|wheel\w*|road|trail|weather|light|usb|portable|secure|safety",r"design|technology|fashion"),
 ("sport_fitness",r"rowing machines?|treadmills?|jump ropes?|weightlifting belts?|exercise benches?|hangboards?|climbing holds?|hiking poles?|golf gloves?|golf putters?|swimming goggles|diving masks?|running belts?|snowshoes?",r"swim\w*|climb\w*|div\w*|trail|mountain|hiking|training|running|exercise|gym|fitness|practice|sport|athlete|workout|lightweight|resistance|adjustable",r"design|technology|fashion|crafts"),
 ("physical_clothing",r"rain jackets?|raincoats?|hiking boots?|running shoes?|nursing bras?|sports bras?|wool socks?|heated gloves?|winter coats?|leather jackets?|boxing gloves?|work boots?|dress shirts?|aprons?|compression socks?|tailored suits?",r"wear\w*|sewn|size|pocket\w*|fabric|cotton|leather|wool|zip\w*|comfortable|ultralight|waterproof|material|breathable|handmade|vegan|organic|stitch\w*|durab\w*",r"fashion|design|crafts"),
 ("textile_craft",r"sewing patterns?|knitting patterns?|crochet patterns?|embroidery kits?|dye kits?|knitting kits?|spinning wheels?|weaving looms?|quilt kits?|yarn bowls?|rug tufting machines?",r"cotton|textile|fabric|yarn|wool|sew\w*|embroid\w*|knit\w*|stitch\w*|needle\w*|hook\w*|handmade|fiber|fibre|pattern\w*|print\w*",r"fashion|design|crafts|art"),
 ("glass_wood_material",r"stained glass panels?|wooden bowls?|ceramic planters?|pottery wheels?|ceramic kiln|stained glass kits?|woodturning tools?|leatherworking tools?|woodworking jigs?|fountain pens?|engraving pens?|ballpoint pens?",r"wood|glass|clay|paint|stain|handmade|mold|ceramic|pottery|ink|carv\w*|engraving|casting|wax|water|drill|finish\w*|metal|paper|machin\w*",r"crafts|art|design|technology"),
 ("building_efficiency",r"air purifiers?|air filters?|water filters?|water purifiers?|shower filters?|water saving showerheads?|faucet filters?|smart thermostats?|portable heaters?|ventilation fans?",r"particles?|filtration|contaminants?|water|air|temperature|filter\w*|heat\w*|dust|health|purify|clean\w*|automati\w*|battery|portable|energy|stainless",r"design|technology"),
 ("practical_software",r"meal planning app|expense tracker|budgeting app|appointment booking software|invoice manager|personal budgeting app|meditation app|sleep tracker|personal finance app|grocery list app|habit tracking app|running tracker|inventory management software|payroll software",r"planning|calendar|financial|expenses?|revenue|spending|routine|meditation|sleep|mindfulness|workout|running|track|report|dashboard|shopping|checklist|mobile",r"technology|design|food"),
 ("signed_stationery",r"letterpress cards?|greeting card sets?|notebook covers?|sketchbook covers?|calligraphy sets?|mailing labels?|return address stamps?|leather journals?|wirebound notebooks?",r"paper|bookbinding|binding|paper stock|ink|writing|sketch\w*|artist|postal|mail|handmade|print\w*|drawing",r"crafts|art|design|publishing"),
 ("focused_food_batch",r"artisan chocolates?|chocolate bars?|vegan cheese|hot sauce|sourdough bakery|sourdough crackers?|kombucha brewery|coffee beans?|coffee roasting|ice cream shop|food truck|vegan ice cream|bottled juice|olive oil|spice blends?|gluten.free bakery",r"ingredients?|recipes?|bottl\w*|flavou?r\w*|serv\w*|culinar\w*|handmade|local|organic|farm\w*|small.batch|ferment\w*|brewing|eat\w*|coffee|vegan|gluten",r"food"),
 ("public_stage_production",r"chamber opera|classical recital|ballet production|solo recital|standup comedy special|stand.up comedy special|live dance performance|touring theater production|theatrical production|new musical|public recital",r"tickets?|performance|choreograph\w*|dancer\w*|singer\w*|musicians?|stage|venue|audience|theat\w*|concert|tour|rehears\w*|perform\w*",r"theater|dance|music|film|art"),
 ("linear_print_nonfiction",r"field guide to (?:birds?|plants?|mushrooms?|insects?|wildflowers?)|gardening handbook|family cookbook|history textbook|recipe booklet|historical memoir|textbook of|poetry chapbook|photographic monograph|essay collection",r"print\w*|pages?|read\w*|history|field|authors?|photographs?|recipes?|cook\w*|herbarium|hardcover|paperback|edition|illustrat\w*|learn\w*",r"publishing|food|photography|art|journalism"),
]
RULES = [(name,words(item),words(operation),words(category)) for name,item,operation,category in FAMILIES]
PURPOSE=words(r"creat\w*|design\w*|fund\w*|rais\w*|mak\w*|build\w*|"
              r"our|my|new|support|bring\w*|open\w*|ship\w*|manufactur\w*|pre.order\w*|"
              r"develop\w*|introduc\w*|laun\w*|help\w*|anyone|everyday|portable|"
              r"the world.s|the ultimate|perfect|first|handmade|crafted|innovative|stylish|"
              r"small.batch|produ\w*|releas\w*|sell\w*|print\w*|limited")


def aliases(row):
    return row.get("alternate_offer_texts") or []


def examine(row):
    title=clean(row.get("title"))
    pitch=clean(row.get("pitch"))
    category=clean(row.get("category"))
    if len(pitch.split())<6:
        return None
    if RISK.search(" ".join((title,pitch,clean(row.get("profile_blurb")),json.dumps(aliases(row),ensure_ascii=False)))):
        return False
    matches=[]
    for group,thing,detail,cat in RULES:
        if not cat.search(category):
            continue
        direct=thing.search(pitch)
        named=thing.search(title)
        if not (named or direct and direct.start()<85 and PURPOSE.search(pitch)):
            continue
        actual=next((m for m in detail.finditer(pitch) if not direct or m.end()<=direct.start() or m.start()>=direct.end()),None)
        if not actual or (named and actual.group() in named.group()):
            continue
        if not direct and not PURPOSE.search(pitch):
            continue
        matches.append((group,(named or direct).group(),actual.group()))
    return matches[0] if len(matches)==1 else None


def main(repo, prev, output, *sources):
    _,reviewed=replay(repo,prev)
    with gzip.open(output/"legacy-credited-native.json.gz","rt") as s:
        reviewed_ids={str(i) for i in json.load(s)}
    reviewed_ids |= {str(i) for platform,i in reviewed if platform=="Kickstarter"}
    census=known_inventory(repo,prev)
    ids, routes, found = defaultdict(set),defaultdict(set),defaultdict(dict)
    mixed=set()
    stats={}
    for source in sources:
        totals=Counter()
        for position,line in enumerate(source.open(),1):
            row=json.loads(line)
            native=str(row["native_id"])
            date=row.get("launch_utc") or ""
            if native in reviewed_ids or not "2010-01-01"<=date[:10]<"2026-12-04":
                continue
            url=urlsplit(row["canonical_url"])
            if url.hostname not in ("www.kickstarter.com","kickstarter.com") or not url.path.startswith("/projects/"):
                continue
            route=url.path.casefold().rstrip("/")
            ids[native].add((route,datetime.fromisoformat(date.replace("Z","+00:00")).isoformat()))
            routes[route].add(native)
            totals["eligible_rows"]+=1
            if result:=examine(row):
                found[native].setdefault(result[0],(source.name,position,row,result))
                totals["matched_rows"]+=1
            elif result is False:
                mixed.add(native)
        with source.open("rb") as stream:
            stats[str(source)]={"sha256":file_digest(stream,"sha256").hexdigest(),"counts":dict(totals)}
    accepted=defaultdict(list)
    withheld=Counter()
    for native,candidates in found.items():
        if len(candidates)!=1 or len(ids[native])!=1 or native in mixed:
            withheld["source_conflict_or_mixed_scope"]+=1
            continue
        route,date=next(iter(ids[native]))
        if len(routes[route])!=1 or native not in census.get(date[:4],set()):
            withheld["known_launch_identity_not_exact"]+=1
            continue
        frame,position,r,(group,item,purpose)=next(iter(candidates.values()))
        fields=("platform","native_id","title","launch_utc","canonical_url","category","source_capture","source_line","source_row_in_line")
        accepted[group].append({**{k:r.get(k) for k in fields},"rule":"stocked_concrete_use_"+group,
                                "verdict":"excluded","offer":item,"use":purpose,"frame":frame,"frame_row":position,
                                "original_pitch":r["pitch"]})
    with (output/"funded-object-decisions.ndjson").open("w") as stream:
        for group in accepted.values():
            for record in group:
                print(json.dumps(record,ensure_ascii=False),file=stream)
    rng=random.Random(72)
    report=dict(frames=stats,eligible_native_ids=len(ids),preflight=len(found),
                holds=dict(withheld),accepted={k:len(v) for k,v in accepted.items()},
                samples={k:rng.sample(v,min(15,len(v))) for k,v in accepted.items()})
    (output/"funded-object-audit.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in report.items() if k!="samples"})


if __name__=="__main__":
    main(*map(Path,sys.argv[1:]))
