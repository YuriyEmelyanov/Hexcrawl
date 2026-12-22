"""Find funded real-world facilities, care and manufacturing in the verified Kickstarter queue."""
import json
import re
import sqlite3
from collections import defaultdict

from creator_cache import root
from creator_local_language import make_row
from review_csv import MIXED_BUNDLE
from review_feb2026_native_snapshot import HOLD,RPG
from review_creator_offer_v6 import GUARDS
from review_join import normalize

patterns = [
   ("real_food_service",r"\b(food truck|food cart|coffee roastery|artisan bakery|cupcake bakery|farmers? market|bakery cafe|vegan bakery|coffee trailer|brick oven pizzeria|gluten.free bakery|pasta shop|catering truck|gelato shop|coffee shop|community kitchen)\b",r"\b(license|permit|espresso machine|commercial kitchen|commercial oven|renovat\w*|freestanding|brick and mortar|location|equipment|kitchen|flavo[u]?rs?|bak\w*|milk|cakes?|bread|pasta|cakes?|doughnuts?|pizza|beans|vegan|menus?|roast\w*|sandwich\w*)\b"),
   ("care_for_animals",r"\b(animal sanctuary|animal shelter|animal hospital|apiary|vet bills?|veterinary bills?|cat rescue|dog rescue|horse rescue|retired racehorses|cat shelter|mobile veterinary clinic)\b",r"\b(rabbits?|cats?|dogs?|horses?|adoption|adopt\w+|medical|surger\w+|injur\w+|neuter\w+|spay\w+|wildlife|bee\w*|volunteers?|rescu\w+|shelter|hives?|vet\w+|rehabilitat\w+|premises|equipment|animals?)\b"),
   ("authored_nonfiction",r"\b(digital cookbook|family cookbook|vegan cookbook|gluten.free cookbook|nonfiction memoir|photography monograph|poetry chapbook|bilingual cookbook|cake decorating book|cookery book|gardening manual|plant identification guide)\b",r"\b(recipes?|photograph\w+|poems?|chapter\w*|print\w+|literary|weekly meals|organic gardens?|planting|harvest|ingredients?|famil\w+|page[s]?|educat\w+|scientific)\b"),
   ("recorded_or_screen_subject",r"\b(documentary series|animated short film|student short film|short documentary|documentary project|independent feature film|documentary feature|indie short film|nonfiction documentary|stop.motion short film|short horror film|short dramedy|feature.length documentary)\b",r"\b(film festival|filmmaker[s]?|cinematograph\w*|actress\w*|actors?|sound design|direct\w+|script|screenplay|follows|interviews?|production|footage|shot on|documenting|based on a true story|animation|director|minutes|cast|filming|filmed|premier\w+)\b"),
   ("non_game_consumer_goods",r"\b(plant based protein powder|running jacket|sourdough starter kit|cast iron skillet|pocket bicycle pump|camping stove|wheelchair ramp|ceramic mug|coffee subscription|gardening gloves|bicycle Helmet|stainless steel water bottle|insulated lunchbox|handmade notebook|reusable coffee cup|screen.printed shirts?|artisanal soap|cold process soap|handmade pottery|candle making kit|beeswax candles?|scented candles?|portable air purifier)\b",r"\b(ingredients?|certified|stainless steel|unscented|materials?|heat treated|handmade|handcraft\w*|lavender|vanilla|recycl\w+|USB|pressur\w+|porcelain|coconut|soy|non.toxic|washable|compostab\w+|cotton|safety|technical|thermal|adjustable|lumen[s]?|lit(?:er|re)[s]?|fabric|allerg\w+|tested|cured|hand.poured|fragrance|color\w*)\b"),
]
patterns = [(kind,re.compile(a,re.I),re.compile(b,re.I)) for kind,a,b in patterns]
protect = re.compile(r"\b(?:role.?playing|table.?top|rpg|battle ?maps?|hex(?:es|crawl|grid)?|board game|miniatur\w*|dice set|fictional guide|interactive|playable|playtest|variant rules|d20|campaign setting|on steam|3d files|starter adventure|modular terrain|game master|fantasy bestiary|fan made game|digital game)\b",re.I)

def verdict(row):
    title,pitch = row[1],row[6]
    if len(pitch)<35 or len(pitch.split())<6:
        return None
    joined=title+" "+pitch
    if any(guard.search(joined) for guard in (protect,RPG,HOLD,MIXED_BUNDLE,*GUARDS)):
        return None
    for name,obj,detail in patterns:
        if (hit:=obj.search(pitch)) and (clue:=detail.search(pitch[:hit.start()]+" "+pitch[hit.end():])):
            return "E:creator_limited_offer_"+name,f"Creator names the funded offer ({hit.group()}) and states a separate factual detail ({clue.group()})."
    return None

known=set(json.loads((root/"current-reviewed-ids.json").read_text())["Kickstarter"])
db=sqlite3.connect(root/"1621-creator-cache.sqlite")
groups=defaultdict(list)
accepted=[]
audit={}
for row in db.execute("SELECT k,title,dt,category,outcome,route,pitch,source,line,archive_member,identity_source,group_name FROM archives ORDER BY k"):
    if row[0] not in known:
        groups[row[0]].append(tuple(row))
for key,rows in groups.items():
    if len({(normalize(row[1]),row[2]) for row in rows})!=1 or len({row[5] for row in rows if row[5]})>1:
        continue
    results=[verdict(row) for row in rows]
    if len(set(results))!=1 or not results[0]:
        continue
    row=rows[0]
    accepted.append(make_row(row,*results[0]))
    audit[key]=[row[1],row[6],row[11]]
(root/"1621-facility-candidates.json").write_text(json.dumps({"rows":accepted,"audit":audit,"tested_native_ids":len(groups)},ensure_ascii=False))
print(len(groups),len(accepted))
