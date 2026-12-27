"""Find specifically described offers in dated, unreconciled Kickstarter portfolio records."""
import json,re,sqlite3
from collections import Counter,defaultdict
from hashlib import sha256
from pathlib import Path
from review_stock import root
# Latest verified remote readback of all three preparatory 25 December runs.
guard=set()
for line in (root/'readback-third/refs.tsv').read_text().splitlines():
    ix,_,_,platform,_=line.split('\t')
    if platform!='Kickstarter':
        continue
    for row in map(json.loads,(root/'readback-third'/f'{ix}.ndjson').open()):
        guard.add(row[0] if isinstance(row,list) else row['native_id'])

RULES = {
 'specific non-game print publication': (
    'publishing,comics,journalism,photography,art',
    r"\b(?:an?\s+(?:illustrated\s+|new\s+|full.color\s+|original\s+|children.s\s+|literary\s+)?(?:book\s+about|novel\s+about|magazine\s+for|book\s+series\s+for|comic\s+about))|(?:print|publish|produce|fund|finish|release|self.publish)\w*\s+(?:(?:my|our|an?|the|this|first|original|new|upcoming|latest|full.color)\s+){0,4}(?:novel|poetry\s+book|memoir|cookbook|comic\s+book|manga\s+series|first\s+issue|newspaper)\b|\b(?:fiction|memoir|publication|newspaper|journal|hardback|paperback)\b.{0,28}\b(?:published\s+by|will\s+be\s+published|from\s+my\s+publisher|signed\s+copies|\d+\s+pages)\b|\b(?:illustrating\s+(?:my|our|this)\s+first\s+book|comic\s+series\s+following|autobiographical\s+comic|printed\s+comic\s+anthology|comic\s+book\s+series\s+for\s+kids|photos?\s+published\s+in\s+a\s+book)\b"),
 'consumer device with named application': (
    'technology,design,crafts,photography,food,fashion',
    r"\b(?:automatic\s+(?:plant\s+waterer|sprinkler\s+controller|window\s+opener|pet\s+feeder|soap\s+dispenser)|(?:portable|easy.to.use|compact|smart|wireless|patented|solar.powered)\s+(?:toilet|projector|oven|grill|safe|fan|cooler|stove|heater|air\s+conditioner|fish\s+finder|blender|toaster|dishwasher|washing\s+machine|cooker|food\s+processor|sewing\s+machine|embroidery\s+machine|dehumidifier|humidifier|label\s+printer|luggage\s+scale|garment\s+steamer|ironing\s+board)|(?:retractable\s+dog\s+leash|furniture\s+for\s+cats|thermometer\s+for\s+cooking|wireless\s+doorbell|battery.powered\s+leaf\s+blower|household\s+recycling\s+bin|lawn\s+mower|washing\s+machine\s+for|toothpaste\s+dispenser|toddler\s+car\s+seat|breast\s+pump|baby\s+monitor|coffee\s+filter\s+holder|pepper\s+grinder|drinking\s+straw\s+cleaner|ice\s+cube\s+tray|baby\s+crib|kitchen\s+countertop|home\s+ventilation\s+system))\b"),
 'named food production or restaurant activity':(
    'food,design,crafts',
    r"\b(?:handmade\s+(?:chocolate|fudge|bread|cookies|cheese|pasta)|family\s+(?:run|owned)\s+(?:bakery|winery|restaurant|vineyard|brewery)|(?:producing|launching|make|creating|open|opening|start|start\s+up)\s+(?:(?:our|your|my|a|an|the|new|first|own|little|local|artisan|artisan.al|fresh|homemade|organic|small)\s+){0,5}(?:pizzeria|ice\s+cream\s+truck|bakery|sandwich\s+shop|vegetable\s+garden|vineyard|chocolate\s+company|bottled\s+juice|specialty\s+coffee|cooking\s+school|food\s+delivery\s+business)|(?:food.service|restaurant)\s+(?:licen[cs]e|permits?|renovation)|[\w-]+\s+and\s+[\w-]+\s+flavou?red\s+(?:chocolate|cookies|ice\s+cream))\b"),
 'named footwear clothing decor or craft item':(
    'fashion,design,art,crafts',
    r"\b(?:(?:designed|recycled|reusable|organic|made|hand.knit|handcrafted|handmade|hand\s+woven|sustainable|embroidered|painted|washable|printed|make|sell|produce|sewing)\s+(?:(?:of|from|our|my|a|an|the|new|custom|cotton|linen|leather|for|some|first|our\s+own)\s+){0,5}(?:purses?|messenger\s+bags?|a\s+quilt|dress(?:es)?|ponchos?|blouses?|swimwear|coats?|jumpsuits?|overalls|roller\s+skates|leather\s+shoes|work\s+boots|head\s+scarves|tea\s+towels?|napkins?|reusable\s+cutlery|curtains?|lampshades?|ceramic\s+tiles?\s+for\s+(?:walls|bathrooms)|jewell?ery\s+for\s+(?:brides|children))|(?:fashion|clothing)\s+label\s+(?:for\s+women|speciali[sz]ing|designed)|(?:wedding|evening)\s+(?:gowns?|dresses)|(?:cashmere|merino\s+wool)\s+(?:sweaters?|cardigans?|socks?))\b"),
 'named film or musical production':(
    'film & video,film-video,music,dance,theater',
    r"\b(?:music\s+video\s+(?:premiere|shoo?t|recording)|film\s+school\s+(?:graduate|graduation|thesis)|documentary\s+production\s+about|first\s+feature.length\s+movie|short\s+documentary\s+following|(?:fund|finish|shoot|film|produce|complete|screening|take)\w*\s+(?:(?:our|my|the|this|an?|local|first|next|own|debut|new|independent|experimental|short|student)\s+){0,6}(?:screenplay|animation\s+series|musical\s+performance|one.act\s+play|stage\s+musical|stage\s+adaptation|shortfilm|ballet\s+production)|(?:acoustic|rock|acapella|bluegrass|rockabilly|jazz|flamenco|opera|country|choir|vocal)\s+(?:recordings?|ensemble|choir|band|set\s+list|studio\s+album|vinyl\s+release))\b"),
 'precise application or online service':(
    'technology,design,food,journalism',
    r"\b(?:app|application|website|web\s+service)\s+(?:for|to|that\s+will|that\s+helps|that\s+lets|that\s+allows)\s+(?:(?:you|people|users|patients|families|musicians|students|kids)\s+)?(?:share\s+recipes|read\s+sheet\s+music|find\s+new\s+music|(?:create|manage)\s+shopping\s+lists|rescue\s+animals|adopt\s+pets|manage\s+appointments|apply\s+for\s+jobs|practice\s+piano|find\s+a\s+babysitter|split\s+rent|pay\s+bills|find\s+eligible\s+scholarships|book\s+a\s+haircut|reserve\s+a\s+table|order\s+groceries|hire\s+a\s+photographer|find\s+apartments|reserve\s+parking|manage\s+your\s+taxes|transfer\s+money\s+(?:to|between))\b"),
}
# Hold signals anywhere in title or text (including an alternate archived sighting).
# These are triage markers. They are never used as positive decisions.
HOLD=re.compile(r"(?i)\b(?:role[\s-]*playing|ttrpg|rpg|game\s+master|table[\s-]*top|dungeons?|hex(?:agonal|crawl|grid|map|es)?|mapping\s+tool|map\s+(?:editor|generator|maker|tool|creation)|cartograph\w*|5e|d\s*&\s*d|dnd|zine\s*quest|dice|adventure\s+module|worldbuilding|game\s+(?:rules|guide|element|mode|piece|system|play)|(?:board|card|print.and.play)\s+game|playing\s+cards?|narrative\s+game|video\s+game|rulebook|playable\s+scenarios?|interactive\s+(?:experience|story|narrative|book|comic)|game\s+world|display\s+for\s+gaming|figurines?|miniatures?|for\s+gamers?|one.page\s+rules?|campaign\s+setting)\b")
BOOK_HOLD=re.compile(r"(?i)\b(?:fantasy|lore|guidebook|demon\w*|bestiary|monster\w*|creature\s+stat\w*|magic\s+system|appendix\s+n|world\s+guide|maps?|gaming|quest|riddles?\s+and\s+puzzles?|d100|mythos|modular|scenario\w*)\b")
MIX=re.compile(r"(?i)\b(?:bonus\s+(?:game|map|rules)|includes\s+(?:a\s+)?(?:game|map\s+maker|original\s+game|set\s+of\s+rules)|creative\s+world\s+of\s+gaming)\b")
rules={name:(cats.split(','),re.compile(pattern,re.I)) for name,(cats,pattern) in RULES.items()}

def decide(t,p,category):
    if len(re.findall(r"[^\W\d_]+",p))<5:
        return None
    joined=' '.join((t+' '+p).split())
    if MIX.search(joined):
        return None
    for name,(cats,pattern) in rules.items():
        if category.split('/')[0] not in cats:continue
        if name=='specific non-game print publication' and BOOK_HOLD.search(joined):
            continue
        if hit:=pattern.search(joined):
            return name,hit.group()
    return None

def main():
    matches,held={},set()
    by=Counter()
    with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
        for i,ar,ix,day,t,p,c in db.execute('select w.* from witness w join project p on p.id=w.id where not p.protected'):
            if i in guard:continue
            if HOLD.search(t+' '+p) or MIX.search(t+' '+p) or (c.split('/')[0] in ('publishing','comics','journalism') and BOOK_HOLD.search(t+' '+p)):
                held.add(i);continue
            if i not in matches and (m:=decide(t,p,c)):
                matches[i]=(ar,ix,day,t,p,c,*m)
        batches=defaultdict(list)
        audit=defaultdict(list)
        for i,date,u,src,idx,flag in db.execute('select * from project order by utc,id'):
            if i in held or i not in matches:continue
            ar,ix,day,t,p,c,tag,proof=matches[i]
            name='purpose4-early' if date[:4]<='2018' else 'purpose4-later'
            batches[name].append([i,date,ar,ix,u,day,t,c,tag,proof,src,idx])
            audit[tag].append([sha256(str(i).encode()).hexdigest()[:12],i,t,proof,p])
            by[name,tag]+=1
    for name,rows in batches.items():
        (root/(name+'.ndjson')).write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows))
    (root/'purpose4-audit.json').write_text(json.dumps({tag:sorted(rows)[:16] for tag,rows in audit.items()},ensure_ascii=False))
    print({name:len(rows) for name,rows in batches.items()},dict(by),flush=True)

if __name__=='__main__':
    main()
