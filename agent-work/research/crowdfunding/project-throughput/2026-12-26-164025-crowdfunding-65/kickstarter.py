import csv, gzip, io, json, re, sys, zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

root, archive = map(Path, sys.argv[1:3])
april=root/"project-throughput/kickstarter-april-2026"
pending={}
for y in range(2010,2027):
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
# Require the explicit type in the title and an independent relevant cue in the pitch.
rules = [
("Food",r"\b(?:bakery|boulangerie|pâtisserie|panader[ií]a|pizzeria|food truck|food trailer|coffee roastery|coffee shop|tea shop|farmers? market|cookbook|microbrewery|brewery|craft beer|kombucha|espresso|cider mill|pickles|farm stand|ice cream shop|soup kitchen)\b",r"\b(?:fresh (?:produce|ingredients|coffee|vegetables)|menu|food|drinks?|cook(?:ing|book)|cuisine|grown|organic|brewing|baristas?|beverages?|beer|bread|catering|desserts?|pastry|pizza|vend(?:ing|ors?)|community kitchen|commercial kitchen|camión de comida|café|bi[eè]re|fromage)\b","Creator's title and pitch identify a food or beverage project"),
("Film & Video",r"\b(?:documentary|short film|feature film|cortometraje|court.métrage|long.métrage|documentario|dokumentarfilm|television pilot|music video|film festival|screening tour)\b",r"\b(?:documentary|cinema|edit(?:ing|ors?)?|director|short film|cortometraje|court.métrage|long.métrage|documental|film(?:s|makers?|ing|ed)?|camera|festival|screening|footage|shot in|picture|production|cinematograph\w*|frames|cast|soundtrack|filmmaker|shoot|filmar|tournage|pel[ií]cula|cineastas?)\b","Creator's title and pitch identify a film or screening project"),
("Music",r"\b(?:debut album|first album|second album|new album|third album|new ep|first ep|debut ep|album release|lp release|vinyl pressing|first cd|second cd|latest cd|new cd|solo album|music festival|concert series|new single|primer [aá]lbum|primer disco|premier album|primo album|debut single|vinyl release)\b",r"\b(?:album|songs?|band|record(?:ing|ing studio)?|releas\w*|music|studio|orchestras?|violin|cello|symphony|jazz|guitar|acoustic|vocals?|sing\w*|trombone|trumpet|track listing|tunes|ensembles?|composition|mix(?:ing)?|master(?:ing)?|producer|cd|vinyl|disco|canciones|group|groupe|musique|concert\w*)\b","Creator's title and pitch identify a recording or performance"),
("Photography",r"\b(?:photo ?book|photography|photographic essay|portraits?|fotoğraf|photographe|photographie)\b",r"\b(?:shots?|shoot(?:ing)?|camera|lenses|camera lens|photograph\w*|photographic prints?|photos|portraits?|exhibition|gallery|darkroom|prints of|film photography|images of)\b","Creator's title and pitch identify a photography project"),
("Dance",r"\b(?:dance festival|dance school|dance studio|dance company|dance production|ballet|dance performance|compagnie de danse)\b",r"\b(?:danc\w*|ballet|choreograph\w*|performance|performers|stage|theat(?:re|er)|dancers|movement work|recital|rehears\w*|workshop|classes|recital)\b","Creator's title and pitch identify a dance project"),
("Theater",r"\b(?:theatre company|theater company|stage play|stage production|theatrical production|community theatre|theatre school|theater school|theat(?:re|er) festival|opera company|opera festival|puppet theatre|puppet theater|stand.up comedy)\b",r"\b(?:cast|theat(?:re|er)|stage|perform\w*|directors?|actors?|rehears\w*|production|theatre company|premiere|venues?|scripts?|festival|plays?|puppets?|audience)\b","Creator's title and pitch identify a theatrical production or venue"),
("Fashion",r"\b(?:swimwear|sunglasses|t. shirts?|t.shirts?|jewell?ery collection|jewellery|jewelry|leather shoes?|leather handbags?|clothing collection|fashion collection|activewear|sportswear|eyewear|bikinis|sneakers?|socks|shirts?|sarongs|scarves|denim jeans|baby clothes)\b",r"\b(?:fashion|fabric|cotton|denim|clothing|apparel|garments?|brand|wardrobe|footwear|materials?|tailor\w*|made from|recycled|design(?:ers?|ed|s)?|sewn|knit\w*|sizes?|breathable|wear|handmade|handcrafted|vegan|collection|woven|leather|silver|gems?|gold|stylish|sustainable)\b","Creator's title and pitch identify an apparel, footwear or jewelry project"),
("Crafts",r"\b(?:candle\w*|handmade soap|handmade pottery|pottery studio|handmade wooden|handmade jewelry|woodworking|weaving|furniture shop|ceramics|pottery|letterpress|screen printing|knitting|leathercraft)\b",r"\b(?:handmade|handcraft\w*|hand.poured|studio|workshop|equipment|loom|textile|tools|wheel|craft\w*|carv\w*|carpent\w*|fabric|yarn|paper|ink|typeset\w*|press|print\w*|hardware|natural materials|fragrance|oil|wax|clay|glaze|kiln|fabrication)\b","Creator's title and pitch identify craft or workshop goods"),
("Technology",r"\b(?:air purifier|remote control|solar charger|power bank|3d scanner|3d printer|electric bicycle|electric bike|bike computer|smart thermostat|phone charger|led bulb|led lighting|bluetooth headphones|headphones|loudspeaker|bluetooth speaker|power supply|solar panels|wifi router|dash cam|webcam)\b",r"\b(?:wireless|electronic|hardware|power|solar|charging|usb|electric|batter\w*|bluetooth|connect\w*|speakers?|amplifier|audio|circuit|display|led|video|light|noise|recharge\w*|sensor|garden|practical|3d print|filament|design|engineering|manufacturing|device)\b","Creator's title and pitch identify an electronics or power product"),
("Publishing",r"\b(?:poetry chapbook|poetry collection|poetry book|collected poems|memoir|cookbook|children.s book|picture book|children.s storybook|a cookbook|recipes|biography|guide to baking|parenting handbook|book of essays)\b",r"\b(?:poem\w*|poetry|essay\w*|memoir|recipe\w*|reading|readers?|book|prose|printing|illustrat\w*|picture|kitchen|baking|cooking|pap(?:er|erback)|autobiogra\w*|narrative|true story|publish\w*|literary)\b","Creator's title and pitch identify a literary or nonfiction publication"),
]
rules = [(cat, re.compile(title, re.I), re.compile(pitch, re.I), desc) for cat, title, pitch, desc in rules]
hold=re.compile(r"\b(?:rpg\w*|table.?top|games?|gaming|ttrpg|jdr|jeu\w*|spiel\w*|juegos?|rollenspiel|m[oö]rk\s*borg|knave|shadowdark|hex\w*|dungeons?|d&d|dnd|maps?|mapping|dice|characters?|board.?game\w*|fantasy|lore|adventures?|r[eé]launch\w*|re.launch\w*|role.?play\w*|visual novels?|playtest\w*|beta access|collectible cards?|bonus rules|interactive|miniatures?|worldbuilding|players?)\b",re.I)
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
        for cat, title_rule, rule, desc in rules:
            if cat.casefold()!=category.casefold(): continue
            if title_rule.search(title) and (match:=rule.search(pitch)) and re.search(r"\b(?:help|support|fund\w*|we (?:will|are|want)|this (?:project|campaign)|our|my|creat\w*|open\w*|produc\w*|record\w*|launch\w*|publish\w*|releas\w*|build\w*|start\w*|mak\w*|showcas\w*|print\w*|bring\w*)\b", pitch, re.I):
                possible[i]=(nt,np,route,{"platform":"Kickstarter","native_id":i,"launch_utc":day,"canonical_url":url,"archive_member":member,"source_csv_line":position,"title":title,"pitch":pitch,"category":category,"rule":desc,"match":match.group(),"status":"exclude_out_of_scope"})
                break
out=[v for i,(t,b,r,v) in possible.items() if titles[t]==blurbs[b]==routes[r]=={i}]
for v in sorted(out,key=lambda v:v["native_id"]): print(json.dumps(v,ensure_ascii=False))
print(json.dumps({"pending_all_years":len(pending),"prior_guard_native_ids":len(ids),"prior_guard_routes":len(old_routes),"valid_new":len(out),"conflicts_or_aliases_held":len(possible)-len(out),"by_offer":dict(Counter(v["rule"] for v in out))}),file=sys.stderr)
