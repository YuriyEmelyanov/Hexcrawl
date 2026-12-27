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
rules = [
("Music", r"\b(?:making music|original composition|album project|recording my music|concert series|debut record|new music video|guitar album|music ensemble|music festival|release (?:this|their|his|her) album|create an album|studio album|music production|new song|mixed and mastered|recording sessions|new recordings|cd release|album of original|recording a full.length|full.length debut|debut cd|studio time|songs that i wrote)\b", "Identified musical performance, recording or release"),
("Film & Video", r"\b(?:film about|film (?:a|our|my) documentary|documentary project|documentary series|documentary feature|documentary about|passion for filmmaking|animated short film|feature.film production|short.film project|web series about|web series starring|web series pilot|pilot episode|independent film project|student film|short film about|student documentary|edit the film|film and edit|film production about|fund the filming|feature.length documentary)\b", "Identified screen production"),
("Publishing", r"\b(?:cookbook|book of poems|book of poetry|book of recipes|children.s picture book|children.s storybook|historical novel|memoir about|collection of poems|collection of poetry|self.publish (?:my|our) (?:first |new )?(?:memoir|poetry|cookbook)|prima raccolta di poesie|recueil de poèmes|livre de cuisine|libro de poemas|libro infantil ilustrado)\b", "Identified literary or nonfiction publication"),
("Art", r"\b(?:gallery exhibit|exhibition (?:of my|of photographs|of paintings)|community arts center|arts education program|artwork for exhibition|restoration of (?:a|the) mural|exhibición de arte|exposition de peintures|exposition photographique|photography exhibition|photography exhibit|establish an art gallery|opening (?:my|our|a) (?:art )?gallery|mural painting|mural in|mural on the|public art installation|outdoor art installation|interactive art installation)\b", "Identified artwork, venue or art education"),
("Photography", r"\b(?:portrait series|family portraits|portraits of|photographic essay|photojournalism project|photographer documenting|collection of photographs|photography book|photo book about|photographic portrait|photographic portraits|photograph (?:the people|the landscape|wildlife)|photographing (?:landscapes|people|birds|wildlife|flowers)|large.format photography|photographic documentation)\b", "Identified photography project"),
("Theater", r"\b(?:stage play|stage production|staged reading|shakespeare production|shakespeare festival|musical production|live stage show|theatre company|theater company|theatre festival|theater festival|theatre production|theater production|immersive theatre production|edinburgh fringe|fringe festival|premiere our play|mount a production|stage a play|produce (?:our|my|a) (?:new |first )?(?:play|musical)|cast and crew|play on stage)\b", "Identified stage production"),
("Food", r"\b(?:new restaurant|open a restaurant|restaurant in|restaurant and bar|buy a food truck|organic farm|farm to table|new brewery|new bakery|brewery in|coffee shop|tea shop|produce organic|vegan bakery|food carts?|vegan restaurant|food delivery|gluten.free bread|food booth|commercial kitchen|craft soda|food trailer|frozen desserts|artisanal cheese|bake (?:fresh|our) bread|farm fresh (?:produce|eggs)|fresh vegetables|fresh roasted coffee|hand roasted coffee)\b", "Identified food product, restaurant or farm"),
("Crafts", r"\b(?:pottery studio|workshop for woodwork|woodworking studio|leather workshop|custom furniture|leather goods|small.batch soap|homemade soap|beeswax candles|scented candles|soy candles|wooden furniture|handmade ceramics|handmade leather|handcrafted furniture|textile workshop|ceramic studio)\b", "Identified physical craft or workshop"),
("Technology", r"\b(?:portable charger|mobile charger|electric skateboard|charging cable|usb cable|wireless microphone|air quality monitor|indoor air quality|smart lock|robot vacuum|home security camera|camera stabilizer|household appliance|lightweight electric scooter|motion sensor lighting|bicycle navigation system|smart irrigation|solar generator|electric folding bicycle|portable solar power)\b", "Identified consumer electronics or energy device"),
("Design", r"\b(?:hiking backpack|gym bag|bike storage|phone holder|key holder|protective case for|travel bag|packing cubes|bamboo (?:utensils|bottles)|carbon fiber wallet|stainless steel wallet|leather bound notebooks?|coffee kettle|coffee brewer|tea kettle|cord organizer|bicycle saddle|bicycle bag|handlebar bag|camping tent|camping hammock|outdoor hammock|foldable chair|foldable table|insulated cooler|pocket knife|edc pen|outdoor furniture|automatic pet feeder)\b", "Identified physical household, cycling or travel product"),
("Fashion", r"\b(?:collection of (?:shoes|clothes|t.shirts|handbags)|made to measure|custom denim|denim jeans|sports apparel|athletic apparel|yoga pants|running socks|leather shoes|leather jackets|vegan leather bags|organic cotton shirts|sustainable apparel|ethical fashion|swimwear collection|collection of jewelry|handmade necklaces|handmade rings|line of jewelry)\b", "Identified apparel or jewelry collection"),
]
rules = [(cat, re.compile(expr, re.I), desc) for cat, expr, desc in rules]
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
