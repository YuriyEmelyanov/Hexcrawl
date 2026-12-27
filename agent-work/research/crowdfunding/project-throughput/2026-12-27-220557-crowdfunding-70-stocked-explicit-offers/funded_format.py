"""Find campaigns with an explicit deliverable and an independent physical or operational property."""
from collections import Counter
import gzip
import json
from pathlib import Path
import random
import re
import sys
import unicodedata
from urllib.parse import urlsplit

from fixed_campaign_offers import classify as classify_pilot
from specific_formats import STRONG_RISK, DIGITAL_RISK, normalize, rx
import reconcile

RULE_DATA = (
    ("published_recipe_collection",
     r"cookbooks?|recipe (?:books?|cards)|cooking guide|baking (?:books?|guide)|collections? of recipes",
     r"(?:\d{2,3} |step.by.step |family |traditional |vegan )recipes?|cooking techniques|"
     r"home cooks?|step.by.step baking|seasonal ingredients|baking bread|cooking instructions|"
     r"sourdough|weeknight meals|meal plan"),
    ("studio_photo_or_printed_art",
     r"photography (?:book|collection|exhibition)|fine art prints?|photo(?:graphs?|graphic) (?:book|prints?|series)|"
     r"prints? of (?:my|our) (?:drawings?|paintings?|photographs?)|gallery exhibition|artist book",
     r"framed|gallery|limited edition prints?|on (?:cotton|paper|canvas)|photographic process|"
     r"physical book of (?:photographs|art)|prints? from the original|gicl[eé]e"),
    ("fixed_recorded_screen_or_stage_work",
     r"documentary (?:film|feature|series)|short (?:film|documentary)|"
     r"full.length film|theatrical production|stage production|recorded radio play|puppet (?:show|performance)",
     r"actors?|film crew|camera operator|post.production|principal photography|"
     r"cast and crew|location filming|screenplay|theatre premiere|actors? rehears|studio recording|"
     r"festival screening|stage rehears|in front of an audience|performance rights"),
    ("named_physical_consumer_textile",
     r"merino wool (?:socks?|scarves|shirts?)|compression socks?|"
     r"leather (?:wallets?|purses?|satchels?|belts?|backpacks?)|"
     r"denim (?:jacket|jeans)|rain (?:jacket|coat)|dog (?:leash|harness|collar|bed)|"
     r"dog carriers?|fitted shoes|menswear|women.s activewear|toddler (?:shoes|boots)|"
     r"waterproof boots|ski jackets?|wool sweaters?|base layer|silk shirts?|travel backpacks?",
     r"washable|water.repellen\w*|waterproof|hand.?(?:stitched|sewn|crafted)|"
     r"full.grain leather|sustainably sourced|made from recycled|lined with|"
     r"comfy fit|shoe size|sizing chart|shock.absor|comfort|breathable|moisture.wick\w*|"
     r"zip.?pockets?|carry|strap|anatomic|organic cotton|bamboo fabric"),
    ("personal_electronic_hardware",
     r"(?:wireless charging|USB.C charging|magnetic charging) (?:docks?|pads?|stands?)|"
     r"solar (?:chargers?|power banks?|lamps?)|(?:USB.C |wireless )?headphone amplifiers?|"
     r"wireless (?:headphones|microphones|chargers|speakers)|desk speakers|digital voice recorder|"
     r"guitar amplifiers?|usb adapt(?:er|or)|HDMI (?:splitter|switch)|"
     r"webcam covers?|phone stylus|iPhone (?:charging )?cases?|iphone mounts?|digital microscope",
     r"mAh|battery|HDMI|Bluetooth|USB.?(?:C|A|PD)|charges? (?:your|a|an)|"
     r"drivers?|cable|time lapse|detachable|easy to carry|plug into|pair with|"
     r"compatible with (?:the |any )?(?:iPhone|android|MacBook|laptops?)|volts?|watts?|lumens?|"
     r"microphone inputs?|amplification|support[s]? (?:2|3|4|5) devices"),
    ("specialized_household_goods",
     r"specialty coffee beans|coffee roasters?|coffee grinders?|"
     r"portable espresso machines?|tea infusers?|tea kettles?|portable camp stoves?|"
     r"cookware|frying pans?|casts? iron pans?|paint brushes|hearth tools|ceramic tableware|"
     r"grow lights?|indoor herb gardens?|wooden cutting boards?|"
     r"tool storage racks?|seasoning mills?|food dehydrators?|home sauerkraut kits?|"
     r"kitchen composters?|soap dispensers?|door stops?|soap bars?|"
     r"bamboo toothbrushes?|electric toothbrushes?|shower caddy|sofa covers?",
     r"built for|replaceable|easy to clean|easy to use at home|dishwasher|energy.efficient|"
     r"coffee grounds|stainless steel|on your desk|temperatures?|cooks? (?:food|meals|rice)|"
     r"modular rack|replace(?:s|able) (?:the |existing )?(?:head|handle)|"
     r"bathroom|countertop|steam pressure|hygiene|stores your|sustainably sourced|handle"),
    ("specific_photography_or_musical_equipment",
     r"(?:contact|ribbon|studio|wireless) microphones?|(?:electric|acoustic|bass) guitars?|"
     r"guitar pickups?|pedalboards?|guitar stands?|guitar pedals?|"
     r"cello bows?|violin pickups?|midi keyboards?|camera mounts?|camera lenses|"
     r"camera bags?|camera grips?|light meters?|camera tripods?|action camera",
     r"pedal effects|tone controls?|voice recording|sound production|studio sessions|"
     r"volume controls?|with a (?:camera|tripod)|lens caps?|shutter|aperture|fits in your|"
     r"USB.C|battery|camera gear|performance|travel|foldable|folds|storage|"
     r"built for (?:guitarists|musicians|photographers)"),
    ("explicit_local_store_or_studio_fitout",
     r"(?:neighbourhood|neighborhood|local) (?:caf[eé]|restaurant|bakery|coffee shop|bookstore|barbershop)|"
     r"local (?:ceramics studio|art studio|recording studio)|brick.and.mortar (?:shop|caf[eé]|store)|"
     r"food truck|mobile bakery|mobile coffee bar",
     r"rent (?:a|the|our) space|refurbish|renovate|buy (?:the |our |a )?(?:oven|kitchen equipment|"
     r"food truck|espresso machine)|furnish|upgrade (?:the |our )?(?:space|kitchen|oven)|"
     r"open (?:a|our|the) (?:new |first )?(?:caf[eé]|restaurant|bakery|coffee shop|studio)|"
     r"fit out|purchase (?:kitchen|baking) equipment"),
    ("published_tabletop_non_role_competition",
     r"tabletop (?:board|card|dice) games?|word games?|party (?:board|card) games?|"
     r"board games?|card games?|cards against|family games?|party games?",
     r"wordplay|scramble (?:the |your )?letters|racing (?:game|to the finish)|"
     r"guess the word|build (?:the|your) highest scoring|win by scoring|earn points by|"
     r"social deduction|matching cards|blind bidding|draft.+cards|"
     r"roll and write|dice placement|area control|set collection|resource management|"
     r"build the most (?:profitable|successful)|highest score|fastest player wins|"
     r"be the first to (?:collect|score|finish)|dice.rolling competition"),
    ("named_small_batch_printed_object",
     r"screen.printed (?:posters?|t.shirts?|art)|illustrated (?:wall |desk )?calendars?|"
     r"hardcover journals?|undated planners?|daily planners?|travel journals?|"
     r"recipe journals?|letterpress (?:notebooks?|cards?|posters?)|"
     r"pin collections?|hard enamel pins?|embroidered patches?|machine embroidered patches?|"
     r"vinyl sticker (?:sheets?|packs?)|acrylic keychains?|acrylic charms?|"
     r"collector.s mugs?|crochet patterns?|sewing patterns?",
     r"screen.printed|hand printed|paper stock|physical prints|notebook pages|"
     r"page count|printed (?:on|in)|complete set|embroider\w*|gold plating|"
     r"glossy|matte finish|nickel|rubber backing|waterproof|"
     r"sticker sheet|printed planner|undated|dotted pages|fabric (?:for|choices)|"
     r"inches tall|designs of|hand.drawn|handmade"),
)
RULES = [(label,rx(noun),rx(detail)) for label,noun,detail in RULE_DATA]
CAMPAIGN_LINK = re.compile(r"/projects/[^/]+/[^/]+$")
TARGET = rx(r"hexcrawl|hex.?grid|hex.?map|hextiles?|hexagons?|regional (?:terrain|map|sandbox)|"
            r"world.?build|cartograph|\bRPG\b|\bTTRPG\b|tabletop role|adventure module|"
            r"playable adventure|solo RPG|d&d|dnd|OSR|OSRIC|mausritter|"
            r"shadowdark|OSE|currencies for a setting|pathfinder|game master|"
            r"visit(?:ing)? (?:the |a )?new (?:region|hex)|rules for hex")
MIXED = rx(r"series of projects|relaunch(?:ed)?|different mediums|multimedia projects?|"
           r"plus (?:our|the|an?|their) (?:setting|adventure|map|game|tool)|"
           r"comes with (?:an?|the) (?:adventure|map|expansion|sourcebook)|"
           r"also (?:includes|produces|creates) (?:an?|the) (?:adventure|map|game|book)|"
           r"bundled (?:with|together)|rewards include (?:a |an )?(?:board game|rpg|rpg rules)|"
           r"co.released with (?:an?|the) (?:rpg|video game|board game)")
def route(row):
    url = urlsplit(row["canonical_url"])
    if url.hostname not in ("www.kickstarter.com","kickstarter.com") or not CAMPAIGN_LINK.fullmatch(url.path.rstrip("/")):
        return None
    return url.path.casefold().rstrip("/")

def offered(row,body):
    title,pitch=normalize(row["title"]),normalize(row["pitch"])
    if (len(pitch.split())<6 or normalize(title)==normalize(pitch)):
        return None
    if result:=classify_pilot(row):
        return result
    for label,noun,detail in RULES:
        item = noun.search(title) or noun.search(pitch)
        if not item:
            continue
        if not noun.search(title):
            evidence = detail.search(pitch[:item.start()]+" "+pitch[item.end():])
        else:
            evidence = detail.search(pitch)
        if not evidence:
            continue
        return {**row,"status":"excluded_explicit_non_target_offer","rule":"stocked_explicit_"+label,
                "named_offer":item.group(),"production_or_play_detail":evidence.group()}
    return None

def main(repo,summary,folder,*frames):
    _,reviewed = reconcile.replay(repo,summary)
    guard={n for p,n in reviewed if p=="Kickstarter"}
    guard.update(json.load(gzip.open(folder/"legacy-credited-native.json.gz","rt")))
    candidates={}
    blocked=set()
    same={}
    gap={}
    refs={}
    stats=Counter()
    for path in frames:
        for i,line in enumerate(path.open(),1):
            row=json.loads(line)
            native=row["native_id"]
            stats["source_variants"]+=1
            if native in guard or row.get("platform")!="Kickstarter":
                stats["prior_credited_rows"]+=1
                continue
            seen_route=route(row)
            instant=(row.get("launch_utc") or "")[:10]
            if not (seen_route and "2010-01-01"<=instant<"2026-12-04"):
                continue
            body=" ".join(normalize(s) for s in (
                row["title"],row["pitch"],row.get("profile_blurb") or "",*row.get("alternate_offer_texts",[])))
            source_identity=same.setdefault(native,(instant,seen_route))
            if source_identity!=(instant,seen_route):
                blocked.add(native)
            if TARGET.search(body) or MIXED.search(body) or STRONG_RISK.search(body) or DIGITAL_RISK.search(body):
                blocked.add(native)
                continue
            if result:=offered(row,body):
                prior=candidates.get(native)
                if prior and prior["rule"]!=result["rule"]:
                    gap[native]=[prior["rule"],result["rule"]]
                    continue
                if prior is None or len(prior["pitch"])<len(row["pitch"]):
                    candidates[native]={**result,"source_frame":str(path),"source_frame_row":i}
    blocked.update(gap)
    passed = {n:r for n,r in candidates.items() if n not in blocked}
    for path,rows in [("explicit-format-candidates.ndjson",passed.values()),
                      ("explicit-format-scope-holds.ndjson",(candidates[k] for k in sorted(candidates.keys() & blocked)))]:
        with (folder/path).open("w") as out:
            for row in rows:
                print(json.dumps(row,ensure_ascii=False),file=out)
    stats.update(unresolved_native_with_text=len(same), exact_candidate_matches=len(candidates),
                 accepted_before_human_review=len(passed), guard_holds=len(candidates.keys() & blocked))
    counts=Counter(r["rule"] for r in passed.values())
    (folder/"format-run-audit.json").write_text(json.dumps({**stats,"by_rule":counts},indent=2)+"\n")
    print(json.dumps({**stats,"by_rule":counts}))
if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:]))
