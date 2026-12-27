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
# Exact declared product form in the title and corroborating creator content.
rules = [
("Publishing",r"\b(?:new cookbook|recipe book|poetry manuscript|travel memoir|photo book|local newspaper|school yearbook|restaurant cookbook|botanical guide|bird guide|garden guide|cook book|cookery book|instruction manual for (?:knitting|cooking|woodworking)|handbook of (?:gardening|sewing)|coloring book)\b",r"\b(?:recipes?|memoir|food|cooking|pictures?|illustrat\w*|colouring|coloring|flowers?|bird\w*|poet\w*|garden|nonfiction|educat\w*|print\w*|paperback|pages?|book|kids|children)\b","Creator identifies a specific nonfiction or colouring publication"),
("Comics",r"\b(?:comic strip collection|collection of comic strips|new webcomic volume|print my webcomic|graphic memoir|new manga volume|comic anthology|new comic anthology|print edition of our comic)\b",r"\b(?:printed|paperback|read\w*|publish\w*|comics?|drawing\w*|anthology|print\w*|illustrat\w*|panels|artist\w*|page\w*|work\w*|sketch\w*)\b","Creator identifies a sequential-art publication"),
("Art",r"\b(?:painting exhibition|art exhibition|solo exhibition|art festival|art gallery|public mural|community mural|painted mural|art residency|artist residency|mosaic mural|art prints|art print collection|glass sculpture|abstract paintings?|wood sculpture|outdoor sculpture|bronze sculpture)\b",r"\b(?:exhib\w*|paint\w*|artworks?|artis\w*|paper|prints?|oils?|canvas|colored|colours?|sculpt\w*|show\w*|creative|collaborativ\w*|printmaking|original|tiles?|display|opening|murals?|workshop|venue|ceramic|local community)\b","Creator identifies visual art or a venue for displaying it"),
("Crafts",r"\b(?:sawmill|woodturning|jewelry workshop|glassblowing|glass blowing|writing instruments|custom fountain pens?|fountain pen ink|mosaic workshop|calligraphy workshop|embroider\w* patterns?|leather goods|candle making|soap making|wall hanging)\b",r"\b(?:wood\w*|studio|workshop|handcraft\w*|natural|material\w*|design\w*|paper|craft\w*|makers?|ink|wax|glass|soy|oil|soap|fabric|fibre|fiber|loom|threads?|needles?|technique\w*)\b","Creator identifies a craft product or craft equipment"),
("Design",r"\b(?:shoe organizers?|doorbell|home security|charging dock|desk organiser|desk organizer|collapsible bottles?|titanium bottles?|camera strap|coffee dripper|storage rack|coffee grinder|cooking knives|kitchen utensils|garden planters?|wooden table|leather backpack|kids furniture|modular furniture|shelf system|indoor lighting|writing desk|mounting bracket|tool box|bookends|travel pillow)\b",r"\b(?:wood|home|household|furniture|desk|bottles?|phone|cups?|portable|pocket|storage|space|modular|compact|organis\w*|organiz\w*|accessor\w*|shelf|recycl\w*|durabl\w*|travel\w*|fabric|leather|stainles\w*|titanium|camera|cooking|coffee|sharp|kitchen|design\w*)\b","Creator identifies a household or travel item"),
("Food",r"\b(?:new restaurant|new bakery|baking bread|local caterer|mobile coffee|neighborhood cafe|coffee cart|preschool lunch|school garden|cheese shop|artisan donuts|artisan bread|honey farm|beekeeping|craft hot sauce|chilli sauce|hot sauce|supper club|street tacos|barbecue trailer|ice cream truck|pop.up supper|natural wine|winery|vineyard|cacao farm)\b",r"\b(?:ingredients?|food|open\w*|new business|coffee|pastry|pizza|lunch|drink|meal|cater\w*|cuisine|cook\w*|dishes?|organic|garden|grow\w*|harvest\w*|seed\w*|bee\w*|spices?|sauces?|wine|winemak\w*|shop|small batch|local|fresh|wine|winery)\b","Creator identifies a food, beverage or growing operation"),
("Photography",r"\b(?:camera gear|dslr camera|portrait photography|photo documentary|wildlife photography|macro photography|landscape photography|concert photography|photo exhibition|travel photography|underwater photography|photographic project|sports photography|film camera|aerial photography)\b",r"\b(?:photos|shoot\w*|photograph\w*|camera|lens|lenses|images|film|archive|professional|project|travel\w*|portraits?|wildlife|prints?|capture\w*|editing|equipment)\b","Creator identifies a photography project or equipment"),
("Journalism",r"\b(?:investigative reporting|investigative journalism|student newspaper|local news|news podcast|independent newspaper|news magazine|daily newspaper|community newsletter|college newspaper|public radio|community radio|news station)\b",r"\b(?:report\w*|newspaper|journalis\w*|radio|news|publish\w*|editor\w*|local|voices?|broadcast\w*|communities|print\w*|media|freedom of (?:the )?press)\b","Creator identifies a news or journalism service"),
("Technology",r"\b(?:solar lanterns?|high.fidelity speakers?|turntable|electric scooter|electric skateboard|electric motorbike|smart alarm clock|brewing controller|garage door opener|fitness tracker|blood pressure monitor|co2 monitor|leak detector|portable espresso machine|local weather station|home irrigation system|noise cancelling earbuds|headphone amplifier)\b",r"\b(?:bluetooth|wireless|smart|led|electronic|hardware|power|solar|charging|usb|electric|batter\w*|connect\w*|speakers?|amplifier|audio|circuit|display|led|video|light|noise|recharge\w*|sensor|garden|practical|device|sound|phone|accuracy|mechanical|system|engineering|automatic)\b","Creator identifies an electronics or power product"),
("Fashion",r"\b(?:handmade handbags|women.s clothing|men.s clothing|traditional clothing|couture show|plus size fashion|ethical streetwear|leather jackets?|handcrafted shoes|vegan footwear|walking boots|cashmere jumps?ers?|custom neckties?|athletic socks|wedding dresses|watch bands|wristwatches|sustainable clothing)\b",r"\b(?:sizes?|cloth\w*|fashion|accessor\w*|ware|footwear|denim|leather|wear|handmade|handcraft\w*|garments?|shoes|factory|production|quality|design\w*|color\w*|style|textile|fabrics?|affordable|comfort|durability)\b","Creator identifies an apparel, footwear or accessory project"),
]
rules = [(cat, re.compile(title,re.I), re.compile(pitch,re.I), desc) for cat,title,pitch,desc in rules]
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
