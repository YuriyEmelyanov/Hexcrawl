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
# Each title specifies the offer and its creator's pitch identifies related use or material.
rules=[
("Food",r"\b(?:taproom|brewpub|food pantry|community cafe|community café|farmers market|vegan bakery|vegan restaurant|fermented beverage|ice cream parlor|urban farming|school kitchen|food cart|bread shop|juice bar|juice shop|mobile cafe|gluten.free bakery|barista cart|pastry store|cake shop|barbecue restaurant|ceremonial tea|boba shop)\b",r"\b(?:ingredients?|food|open\w*|business|coffee|pastry|pizza|lunch|drink|meal|cater\w*|cuisine|cook\w*|dishes?|organic|garden|grow\w*|harvest\w*|seed\w*|spices?|sauces?|wine|winemak\w*|shop|small batch|local|fresh|tea|wine|brew\w*|cakes?|juice|plant|fruits?)\b","Creator identifies a food or beverage project"),
("Music",r"\b(?:recording our music|solo cd|demo cd|choir in concert|choir concert|touring choir|new music release|folk album|blues album|rock album|pop album|seventh album|jazz album|gospel album|classical album|piano album|string quartet album|choral recording|vinyl album|double album|tape release|concert recording|instrumental ep|instrumental album)\b",r"\b(?:album|songs?|band|record\w*|releas\w*|music|studio|orchestras?|violin|cello|symphony|jazz|guitar|acoustic|vocals?|sing\w*|trombone|trumpet|tracks?|tunes|ensembles?|composition|mix(?:ing)?|master(?:ing)?|producer|cd|vinyl|disco|canciones|group|groupe|musique|concert\w*)\b","Creator identifies a music release or performance"),
("Film & Video",r"\b(?:feature.length doc|cinema documentary|animated short|directorial debut|comedy short|40.minute film|20.minute film|animation graduation film|student animation|student short|first feature film|first feature|short narrative film|historical documentary|environmental documentary|nature documentary|concert documentary|film school graduate project|short documentary|documentary film festival)\b",r"\b(?:documentary|cinema|edit(?:ing|ors?)?|director|short film|cortometraje|court.métrage|long.métrage|documental|film(?:s|makers?|ing|ed)?|camera|festival|screening|footage|shot in|picture|production|cinematograph\w*|frames|cast|soundtrack|filmmaker|shoot|filmar|tournage|pel[ií]cula|cineastas?)\b","Creator identifies a film or screening project"),
("Art",r"\b(?:art installation|outdoor art|printmaking studio|exhibition space|art exhibit|art space|installation art|public art|gallery opening|portrait project|painting studio|abstract art prints|artist monograph|woodcut prints|watercolou?r exhibition|silkscreen print edition|community sculpture)\b",r"\b(?:exhib\w*|paint\w*|artworks?|artis\w*|paper|prints?|oils?|canvas|colored|colours?|sculpt\w*|show\w*|creative|collaborativ\w*|printmaking|original|tiles?|display|opening|murals?|workshop|venue|ceramic|local community)\b","Creator identifies artwork or art event"),
("Fashion",r"\b(?:surfwear|workwear|leather boots|fair.trade clothing|organic cotton apparel|ethically made clothes|fair.trade apparel|digital printed scarves|ponchos?|baby clothing|children.s clothing|designer kidswear|athleisure|hoodies|watches|polo shirts|shirt line|neckties?|maternity clothes|custom socks|riding boots|bike shorts|menswear|leather belts|cotton dresses)\b",r"\b(?:sizes?|cloth\w*|fashion|accessor\w*|ware|footwear|denim|leather|wear|handmade|handcraft\w*|garments?|shoes|factory|production|quality|design\w*|color\w*|style|textile|fabrics?|affordable|comfort|durability)\b","Creator identifies apparel, footwear or accessories"),
("Design",r"\b(?:laptop case|travel organizers?|portable chair|foldable chair|folding stool|key chains?|sleeping pads?|sleeping bag|camping cookware|camp stove|cookware set|suitcase|wallets?|timekeeping|titanium spoon|lightweight tent|duffel bag|coffee brewer|espresso cups?|tea infusers?|vacuum bottle|shoulder bag|wall clock|pen holder)\b",r"\b(?:wood|home|household|furniture|desk|bottles?|phone|cups?|portable|pocket|storage|space|modular|compact|organis\w*|organiz\w*|accessor\w*|shelf|recycl\w*|durabl\w*|travel\w*|fabric|leather|stainles\w*|titanium|camera|cooking|coffee|sharp|kitchen|design\w*|brew|outdoor\w*|lightweight)\b","Creator identifies a specific consumer product"),
("Photography",r"\b(?:photographing wildlife|photojournalism|analog photography|analogue photography|concert photos|tour photo book|film photography|wildlife portraits|fine art photography|nature photography|photo documentary|portrait pictures|landscape photographs|photography in)\b",r"\b(?:photos|shoot\w*|photograph\w*|camera|lens|lenses|images|film|archive|professional|project|travel\w*|portraits?|wildlife|prints?|capture\w*|editing|equipment)\b","Creator identifies a photography project"),
("Publishing",r"\b(?:self.published memoir|poetry chapbook|collection of poems|book of poems|autobiographical book|book of essays|children.s picture book|children.s science book|illustrated recipe book|travel photography book|romance novel|historical crime novel|books for children|family history book|visual anthropology|biography of|cycling memoir|birding guide|field guide to (?:birds|flowers|trees|butterflies|bees))\b",r"\b(?:poem\w*|poetry|essay\w*|memoir|recipe\w*|reading|readers?|book|prose|printing|illustrat\w*|picture|kitchen|baking|cooking|pap(?:er|erback)|autobiogra\w*|narrative|true story|publish\w*|literary|family|history|nature|photograph\w*|trees|flowers|birds)\b","Creator identifies specific literary or nonfiction publishing"),
("Technology",r"\b(?:electric cargo bike|ebike|e.bike|portable speaker|stereo amplifier|personal air monitor|weatherproof camera|rechargeable earbuds|mobile security camera|android tablet|document scanner|portable monitor|wearable alarm|water filtration device|ultrasonic humidifier|air conditioner|usb microphone|cable winder|headphone jack adapter|laptop power adapter)\b",r"\b(?:bluetooth|wireless|smart|led|electronic|hardware|power|solar|charging|usb|electric|batter\w*|connect\w*|speakers?|amplifier|audio|circuit|display|led|video|light|noise|recharge\w*|sensor|garden|practical|device|sound|phone|accuracy|mechanical|system|engineering|automatic)\b","Creator identifies a specific electronics or utility product"),
]
rules = [(cat,re.compile(title,re.I),re.compile(pitch,re.I),desc) for cat,title,pitch,desc in rules]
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
