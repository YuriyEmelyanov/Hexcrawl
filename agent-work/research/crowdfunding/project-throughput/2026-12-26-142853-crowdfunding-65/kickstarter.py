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
rules=[
 ("Film & Video",r"\b(?:documentary (?:feature|about|project|on)|film (?:documentary|production|premiere|screening)|graduation film|student film|indie film|short (?:video|documentary|movie)|feature length|documentary photography|post.production for (?:the|my|our) film|web (?:series|documentary)|comedy webseries|fiction film|television pilot|public television)\b","Creator states a bounded screen production or film event"),
 ("Music",r"\b(?:vinyl record|vinyl pressing|pressing (?:vinyl|records)|first (?:album|ep|cd)|second (?:album|ep|cd)|cd release|new (?:album|ep|cd)|concert tour|studio recording|recording session|record (?:an|our|my) album|christmas album|concert performance|music education|classical concert|jazz concert|symphony orchestra|record our songs|music lessons|marching band|debut (?:ep|cd)|piano recital|choir tour)\b","Creator states a music release, event or education offer"),
 ("Food",r"\b(?:bottled sauce|sauce company|sandwich shop|ice cream (?:shop|parlor|truck)|vegan cafe|coffee (?:beans|brand)|chocolate (?:bars|shop)|tea shop|organic tea|maple syrup|juice bar|food pantry|food cart|edible garden|seedlings|locally grown produce|food bank|vegetable farm|farm stand|market garden|backyard chickens|beekeeping equipment|honey bees|commercial kitchen|commercial bakery|sourdough bread|frozen yogurt|cider mill|mobile kitchen|butcher shop|kombucha|prepared meals)\b","Creator states a named food, venue or agricultural activity"),
 ("Theater",r"\b(?:new musical|stage lights|theatre company|theater company|theatrical performance|live theatre|live theater|stage adaptation|full.length musical|fringe festival|theatre space|theater space|black box theatre|puppet (?:show|performance)|puppetry (?:festival|production)|stage show|musical theatre|musical theater|theatrical adaptation|comedy performance|comedy festival|opera company|live performance)\b","Creator states a staged event or theatre production"),
 ("Fashion",r"\b(?:womenswear|menswear|leather bags|fashion (?:week|label|brand)|leather wallets|leather shoes|handmade (?:knitwear|socks|bags)|clothing business|organic cotton|bamboo fabric|hooded sweatshirts|collectible enamel pins|handmade earrings|organic textiles|handmade boots|cycling apparel|cotton shirts|maternity clothing|toddler clothes|graphic tees|running shoes|bridal collection|wedding dresses|watch bands)\b","Creator describes a physical clothing, footwear or fashion accessory offer"),
 ("Photography",r"\b(?:photographic portraits|photographic project|travel photography|fine art photography|photography studio|portrait photography|photography workshop|photography book|photo exhibition|documentary photography|portrait project|photographic print|photographic series|limited edition prints)\b","Creator describes a specific photographic project or deliverable"),
 ("Publishing",r"\b(?:printed cookbook|autobiographical book|book of essays|guide to gardening|oral history book|recipe book|family cookbook|nonfiction book|illustrated biography|collection of poetry|young children.s book|historical novel|books of poetry|book of photographs|short story collection|illustrated children.s book|art history book|comic book series|instructional book|historical fiction novel|novel in paperback)\b","Creator describes a literary or nonfiction publication"),
 ("Art",r"\b(?:gallery space|art gallery|public mural|community mural|art mural|street mural|art studio|fine art prints|gallery show|group exhibition|art festival|open studios|oil paintings|limited edition art prints|painting exhibition|art workshop|ceramic sculptures|glass sculpture|outdoor sculpture|artist residency|arts residency|studio space for artists)\b","Creator describes a physical artwork, exhibition or gallery"),
 ("Dance",r"\b(?:dance company|dance production|dance studio|choreography (?:workshop|festival)|dance school|dance ensemble|ballet company|ballet performance|dance troupe)\b","Creator describes a dance production, program or venue"),
 ("Crafts",r"\b(?:handmade (?:soap|pens|furniture|pottery|jewelry|quilts)|handcrafted (?:wooden|leather) (?:pens|wallets|bags|furniture)|ceramic cookware|glass blowing|handmade journals|screen printing studio|wooden shelves|woven scarves|knitting patterns|ceramics workshop|upholstery workshop|soap making|candle making)\b","Creator describes a physical craft product or production workshop"),
 ("Design",r"\b(?:bike rack|bicycle rack|bicycle lights|bike lights|mason jar lids|folding (?:table|chair)|desk organizer|kitchen utensils|wooden chairs|water bottle holder|reusable coffee cup|reusable shopping bags|bamboo toothbrush|wooden cutting board|garden planter|storage containers|wall mounted desk|pet carrier|pet bed|dog leash|dog collar|phone stand|charging dock|laptop stand)\b","Creator describes a tangible household, mobility or pet product"),
 ("Journalism",r"\b(?:news magazine|investigative journalism|independent newspaper|journalism conference|local newspaper|digital newspaper|news podcast|journalism course|local news publication|bilingual newspaper)\b","Creator describes a journalism publication or program"),
]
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
