import csv, gzip, io, json, re, sys, zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

root, archive = map(Path, sys.argv[1:3])
april=root/"project-throughput/kickstarter-april-2026"
pending={}
for y in range(2010,2019):
    for line in gzip.open(april/f"ks-apr2026-{y}.tsv.gz","rt"):
        i,state=line.strip().split("\t")[:2]
        if state.startswith("U"): pending[int(i)]=y
ids=set()
old_routes=set()
def identity(url):
    path=urlsplit(url).path.strip("/").lower().split("/")
    return "/".join(path[:3]) if len(path)>=3 and path[0]=="projects" else ""
def read(obj):
    if isinstance(obj,dict):
        ks=False
        for key in ("canonical_url","url","project_url","campaign_url","path"):
            u=obj.get(key)
            if isinstance(u,str) and ("kickstarter.com/projects/" in u or u.startswith("/projects/")):
                ks=True
                if route:=identity(u): old_routes.add(route)
        if ks or str(obj.get("platform","")).lower()=="kickstarter":
            for k in ("native_id","project_id","id"):
                i=str(obj.get(k,""))
                if i.isdigit(): ids.add(int(i))
        for k in ("Kickstarter","kickstarter"):
            if isinstance(obj.get(k),list): ids.update(int(i) for i in obj[k] if str(i).isdigit())
        for val in obj.values():
            if isinstance(val,(list,dict)): read(val)
    elif isinstance(obj,list):
        if len(obj)>5 and isinstance(obj[0],int) and any(isinstance(v,str) and "kickstarter.com/projects/" in v for v in obj[1:7]):
            ids.add(obj[0])
            old_routes.update(identity(v) for v in obj[1:7] if isinstance(v,str) and "kickstarter.com/projects/" in v)
        else:
            for val in obj: read(val)
for p in sorted(root.rglob("*")):
    if p.suffix not in {".json",".ndjson"}: continue
    text=p.read_text()
    if "kickstarter" not in text.lower(): continue
    if p.suffix==".json": read(json.loads(text))
    else:
        for line in text.split("\n"):
            if line.strip(): read(json.loads(line))
def stamp(s):
    if s.isdigit():
        try: return datetime.fromtimestamp(int(s),timezone.utc).isoformat()
        except (ValueError,OverflowError,OSError): return ""
    return s.replace(" UTC","+00:00").replace(" ","T") if s.endswith(" UTC") else ""
def phrase(s):
    return " ".join(re.findall(r"[^\W_]+",s.casefold()))
rules=[('Technology', '\\b(?:solar panels?|solar chargers?|solar.powered charg\\w*|3d printer|3d printing filament|portable power bank|usb charg\\w*|wireless charg\\w*|lithium battery|portable batteries|water filtration|weather station|smart thermostat|home automation|energy monitor|wireless earbuds|bluetooth (?:speaker|headphones|headset)|portable speakers|audio amplifier|headphone amplifier|smart doorbell|air purifier|rechargeable flashlight|wearable (?:fitness tracker|camera)|fitness tracking|hearing aid|adaptive keyboard|smart watch|smartwatch|electric (?:bicycle|bike|scooter)|motorized skateboard|hydroponic (?:garden|system)|electric vehicle charg\\w*|mobile phone charger|cable management|soldering station)\\b', 'Creator offer: Physical electronics, energy or communications product'), ('Design', '\\b(?:leather wallets?|card holders?|minimalist wallets?|messenger bags?|work bags?|travel backpacks?|luggage straps?|camping chairs?|camping stoves?|travel pillows?|baby carriers?|stainless steel bottles?|pour over coffee|coffee filters?|coffee grinders?|reusable straws?|cutlery sets?|folding desks?|portable standing desks?|laptop sleeves?|phone cases?|ipad cases?|iphone cases?|camera straps?|camera mounts?|camera bags?|pocket flashlights?|garden tools?|gardening tools?|kitchen knives|salt and pepper mills|cutting boards?|door handles?|door locks?|reusable lunch bags?|wooden pens?|fountain pens?|mechanical pencils?|shoe racks?|wall clocks?|travel adapters?|charging stations?|wireless speakers?|waterproof bags?|waterproof jackets?|bike helmets?|bicycle helmets?|bike locks?|sunglasses|electric skateboards?|key organizers?|shoelaces|compression socks|pet beds?|dog collars?|dog harnesses?|bicycle pedals?|reusable water bottles?|desk lamps?|bike fenders?|soap dispensers?|titanium mugs?|tea infusers?|travel mugs?|travel organizers?|seat cushions?|kitchen scales?|beach towels?|handmade notebooks?)\\b', 'Creator offer: Specific physical product for everyday use'), ('Music', '\\b(?:record (?:a|our|my|the|their) (?:first |new |debut |next |live |second )?(?:cd|record|ep|album)|recording (?:our|my|the|their|a) (?:first |new |debut |next |live |second )?(?:album|record|cd|ep)|release (?:of )?(?:our|my|the|their|a) (?:first |new |debut |next |live |second )?(?:album|record|cd|ep)|solo album|first solo record|first full length|debut solo|vinyl pressing|limited edition vinyl|live jazz|classical music concert|second full length|singles and music videos|new music album|full length record|press (?:on |our |my )?vinyl|recording of (?:songs|music|a symphony)|studio (?:recording|time)|recording and mixing|gospel album|original songs|album artwork)\\b', 'Creator offer: Recording, manufacture or publication of specified music'), ('Food', '\\b(?:organic vegetables|organic produce|organic herbs|grain mill|small.batch (?:sauces|hot sauce|salsa|coffee|beer|chocolate)|craft (?:beer|brewery|chocolate)|bottled beverage|kombucha brewery|handmade (?:pasta|chocolate)|roasting coffee|coffee beans|culinary school|brand of (?:tea|coffee|olive oil)|olive oil|cheese shop|pizza oven|pizza shop|mobile pizza|farm kitchen|catering business|sustainable farming|organic orchard|community farm|community food|community (?:pantry|kitchen)|street food|artisan (?:bread|bakery|chocolate|cheese)|pastry shop|gluten.free bakery|urban farm|vegetable gardens?|greenhouse|school gardens?|hydroponics)\\b', 'Creator offer: Named food product, restaurant service or agricultural activity'), ('Journalism', '\\b(?:local news|long.form journalism|investigative reporting|local journalism|national newspaper|alternative newspaper|public radio|radio documentary|community radio|print edition|daily newspaper|independent magazine|news website|weekly newspaper|free newspaper|news (?:publication|coverage)|magazine website|online news site|reporting on)\\b', 'Creator offer: Identified journalistic publication, reporting or community media'), ('Fashion', '\\b(?:t.shirts?|handmade jewelry|fashion accessories|clothing collection|line of (?:clothing|apparel)|limited edition shirts|wristwatches|leather goods|sportswear|handmade clothing|knitted garments|line of accessories|apparel company|clothing company|earrings|sterling silver jewelry|handmade bags|recycled clothes|ceremonial clothing|printed shirts|streetwear|sustainable clothing)\\b', 'Creator offer: Identified clothing, footwear or apparel'), ('Film & Video', '\\b(?:documentary (?:following|that follows|exploring)|cinematography|director of photography|film crew|film school|filmmakers|filming (?:in|of)|filming (?:the|our|my|a) (?:movie|film|series|documentary)|camera equipment|film equipment|film (?:school|shoot)|film edit|short horror film|horror short|post.production|cinema screenings|independent cinema|screening of the film|manuscript to the screen|short (?:student|narrative|comedy) film)\\b', 'Creator offer: Identified film, television or video production')]
rules=[(c,re.compile(r,re.I),n) for c,r,n in rules]
hold=re.compile(r"\b(?:rpg\w*|table.?top|games?|gaming|hex\w*|dungeons?|d&d|dnd|maps?|mapping|dice|characters?|board.?game\w*|fantasy|lore|adventures?|r[eé]launch\w*|re.launch\w*|role.?play\w*|visual novels?|playtest\w*|beta access|collectible cards?|bonus rules|interactive|miniatures?|worldbuilding|players?)\b",re.I)
routes=defaultdict(set)
titles=defaultdict(set)
blurbs=defaultdict(set)
possible={}
member="Kickstarter Full Campaigns_694062_25_April_2026.csv"
with zipfile.ZipFile(archive) as az, az.open(member) as raw:
    for position,row in enumerate(csv.DictReader(io.TextIOWrapper(raw,encoding="utf-8-sig",errors="strict")),2):
        value=row["id"]
        if not value.isdigit(): continue
        i=int(value)
        title,pitch,url=row["name"] or "",row["blurb"] or "",row["project_url"] or ""
        route=identity(url)
        if route: routes[route].add(i)
        nt=phrase(re.sub(r"\s*\((?:canceled|cancelled|suspended)\)\s*$","",title,flags=re.I))
        np=phrase(pitch)
        if nt: titles[nt].add(i)
        if len(np.split())>=8: blurbs[np].add(i)
        if i not in pending or i in ids or not route or route in old_routes or i in possible: continue
        day=stamp(row["launched_at"] or "")
        if day[:4]!=str(pending[i]) or row["state"] not in {"successful","failed","canceled","cancelled","suspended","live"}: continue
        if not nt or len(np.split())<12 or nt==np or hold.search(title+" "+pitch+" "+(row["profile_blurb"] or "")): continue
        category=row["category_parent_name"] or row["category_name"]
        for cat, rule, desc in rules:
            if cat.casefold()!=category.casefold(): continue
            if (match:=rule.search(pitch)) and re.search(r"\b(?:help|support|fund\w*|we (?:will|are|want)|this (?:project|campaign)|our|my|creat\w*|open\w*|produc\w*|record\w*|launch\w*|publish\w*|releas\w*|build\w*|start\w*|mak\w*|showcas\w*|print\w*|bring\w*)\b", pitch, re.I):
                possible[i]=(nt,np,route,{"platform":"Kickstarter","native_id":i,"launch_utc":day,"canonical_url":url,"archive_member":member,"source_csv_line":position,"title":title,"pitch":pitch,"category":category,"rule":desc,"match":match.group(),"status":"exclude_out_of_scope"})
                break
out=[v for i,(t,b,r,v) in possible.items() if titles[t]==blurbs[b]==routes[r]=={i}]
for v in sorted(out,key=lambda v:v["native_id"]): print(json.dumps(v,ensure_ascii=False))
print(json.dumps({"pending_early":len(pending),"prior_guard_native_ids":len(ids),"prior_guard_routes":len(old_routes),"valid_new":len(out),"conflicts_or_aliases_held":len(possible)-len(out),"by_offer":dict(Counter(v["rule"] for v in out))}),file=sys.stderr)
