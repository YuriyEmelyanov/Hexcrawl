"""Find new only corroborated offers across the retained dated Kickstarter archives."""
from collections import Counter
import json
from pathlib import Path
import re
from importlib import import_module

here = Path(__file__).parent
base = import_module("2257_kickstarter_specific_pitch")
specifications = [
    (
        "dedicated_furniture_and_fittings",
        r"\b(?:chair|sofa|bookcase|mattress|wall shelves|standing desk|computer desk|"
        r"shoe rack|lighting fixture|coat rack|nightstand|sleeping pad|dog bed|planter box)\b",
        r"\b(?:solid wood|alumini?um frame|bentwood|hand.crafted|adjustable height|"
        r"upholster\w*|memory foam|organic latex|bamboo|birch plywood|steel frame|cabinetmaker|"
        r"upcycled (?:wood|timber)|durable fabric|foam cushioning|storage compartments|"
        r"reclin\w*|sustainable hardwood|cushions?|lumbar|table legs|standing position)\b",
    ),
    (
        "specified_motion_or_fitness_equipment",
        r"\b(?:jump rope|barbells?|pull.up bar|dumbbells?|kettlebells?|exercise bike|"
        r"fitness tracker|running shoes|rowing machine|snowboard|trailer hitch|"
        r"bicycle helmet|electric bike|bicycle rack|bike rack|roller skates|skateboard)\b",
        r"\b(?:riders?|wheelbase|trucks and wheels|airless tires|training|workouts?|"
        r"calorie tracker|exercise|pulley|pedalling|pounds|kilograms|sweat|"
        r"speedometer|road legal|battery range|suspension|helmet shell|"
        r"fibreglass|fiber glass|carbon fiber|speed|deck construction|skatepark)\b",
    ),
    (
        "staged_or_recorded_noninteractive_work",
        r"\b(?:an? |the |our |my )?(?:debut musical|dance film|puppet film|music documentary|"
        r"stand.up comedy album|stage comedy|opera production|feature.length documentary|"
        r"documentary (?:feature|series)|short horror film|cinema documentary|"
        r"film festival|dance theatre|dance theater|filmed concert|choir recording|choral album)\b",
        r"\b(?:principal photography|performances?|post.production|cinema|"
        r"choreograph\w*|premiere|film director|directed by|rehears\w*|"
        r"compos\w*|interviews?|audienc\w*|crewmembers?|seats|"
        r"twelve tracks|recording studio|vinyl pressing|costumes|projector|"
        r"\d+(?:-| )minute|sold.out|film school|theat(?:er|re)|actors?|on tour|"
        r"choral|opera house|camera|soundtrack|sound engineers?)\b",
    ),
    (
        "personal_care_and_textile_service",
        r"\b(?:flannel shirts?|hair care|hand cream|waxed jackets?|"
        r"wool socks?|compression socks|printed scarves|silk scarves|dress shoes|"
        r"wedding dresses|tailored suits|swim trunks|reusable diapers|running tights|"
        r"body butter|massage oil|safety razor|shaving cream|bath bombs?)\b",
        r"\b(?:shea butter|natural oils?|fleece|alpaca|wicking|superwash|"
        r"hand[ -]sewn|knit\w*|\d+% cotton|\d+% merino|"
        r"skin[ -]safe|natural ingredients|plant[ -]based|"
        r"antimicrobial|exfoliat\w*|moisturiz\w*|textiles?|"
        r"fabric|buttons?|seams?|stitch\w*|waterproof|blend|"
        r"shaving blades?|silicone|paraben.free|sensitive skin)\b",
    ),
    (
        "specialized_kitchen_and_household_device",
        r"\b(?:frying pan|kitchen mixer|bottle opener|standing lamp|"
        r"espresso maker|espresso machine|pour.over brewer|coffee brewer|"
        r"kitchen scale|washing machine|laundry rack|folding clothesline|"
        r"solar oven|pizza oven|beehive|bird feeder|compost bin|garden hose|"
        r"spray bottle|watering system|toothbrush holder|toothbrush heads|"
        r"remote pet feeder|automatic feeder|food storage containers?)\b",
        r"\b(?:coffee beans|brewing|stainless steel|dishwasher|"
        r"food.grade|bpa.free|temperature|grind settings?|cast iron|roast\w*|"
        r"heat|kettle|self.cleaning|non.stick|porcelain|grill\w*|"
        r"recycl\w*|grams|sealed lid|air.tight|watering plants|hose connectors?|"
        r"foldable|thermometer|rotating drum|odor|ferment\w*|"
        r"fill\w*|machines?|water tank|drain\w*|birds?|honey|pet food|dispens\w*)\b",
    ),
    (
        "named_venue_construction_and_food_service",
        r"\b(?:wood.fired bakery|microbrewery|brewpub|culinary school|commercial kitchen|"
        r"community garden|community farm|urban farm|hydroponic greenhouse|"
        r"vegan food truck|ice cream parlor|coffee roastery|dairy farm|"
        r"pet shelter|animal sanctuary|veterinary clinic|animal hospital)\b",
        r"\b(?:hops|brew\w*|organic produce|produce|meat|ingredients|farmers?|"
        r"beekeep\w*|planting|growing|cultivat\w*|greenhouse|vegetables?|plant.based|"
        r"livestock|chickens?|rescue animals|rescu\w*|shelter dogs|cats|"
        r"commercial oven|compost|seating|menu|cooking|renovat\w*|"
        r"local eat\w*|coffee beans|ingredients|wine makers?)\b",
    ),
]
rules=[(code,re.compile(product,re.I),re.compile(detail,re.I)) for code,product,detail in specifications]
prior_review=base.review
driver=import_module("2016_native_affirmative_offers")
guard=re.compile(r"\b(?:gam(?:e|es|ing)|playable|playtested|interactive|RPG|D&D|rounds? of play)\b",re.I)

def review(title,pitch):
    if not pitch or len(pitch)<47 or base.scope_guard.search(title+" "+pitch) or guard.search(title+" "+pitch):
        return None
    if prior_review(title,pitch):
        return None
    for code,product,detail in rules:
        named=product.search(title)
        if named:
            confirming=next((x for x in detail.finditer(pitch) if x.group().casefold() not in named.group().casefold()),None)
            if confirming:
                return code,named.group(),confirming.group()
    return None

prior_keys=base.excluded_keys
def excluded_keys():
    known = prior_keys()
    known.update(r["native_id"] for r in json.loads((here/"r4-specific-pitch-candidates.json").read_text()))
    return known

class OutPath:
    def __init__(self,path):
        self.path=path
        self.parent=path.parent
    def __truediv__(self,path):
        if path=="r4-specific-pitch-candidates.json":
            return self.path/"r5-kickstarter-purpose-candidates.json"
        return self.path/path

base.excluded_keys=excluded_keys
base.review=review
base.location=OutPath(here)
base.main()
