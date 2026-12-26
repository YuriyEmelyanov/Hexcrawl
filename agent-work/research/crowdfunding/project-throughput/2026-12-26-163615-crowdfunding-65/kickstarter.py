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
# Match a physical or media deliverable instead of broad words such as "project".
rules = [
("Film & Video", r"\b(?:completing (?:our|the|this) film|completion of (?:this|our|the) (?:feature |documentary )?film|a documentary on|documentary tells the story|release of (?:our|the|my) documentary|feature length doc|independent feature film|shot on (?:super )?16mm|behind the scenes of (?:our|the) film|short documentary|web.series|series of short films|feature length film|directorial debut|comedy pilot|distribute (?:the|my|our) film|film will be shot|award.winning filmmaker|cinematic (?:short film|documentary)|film project by|documentary filmmaker|documentaire|court.métrage|long.métrage|un cortometraje|cortometraje de|terminar el documental)\b", "Identified audiovisual production"),
("Music", r"\b(?:debut single|new single by|[0-9]+.track album|[0-9]+ songs on (?:the|my|our) album|musical recordings|studio sessions|recorded in (?:a|our|my|the) studio|guitar recordings|an acoustic record|an acoustic cd|a live album|pressing (?:[0-9]+ copies|a record)|engineer and producer|master the record|an album featuring|independent music label|print (?:the|our) cds|release (?:this|my|our|a) new record|production of (?:this|our|the|a|an) (?:new |debut )?album|studio (?:fees|recordings)|live concert recording|nueva producción musical|grabación de (?:mi|nuestro|un) (?:álbum|disco)|primo disco|album de musique|album de chansons)\b", "Identified concert or music production"),
("Publishing", r"\b(?:picture book for (?:kids|children|young readers)|picture book about|read.aloud (?:book|story)|illustrated children's book|children's book about|kids' book about|first published (?:novel|memoir|cookbook)|cook book|cookery book|coffee.table book of (?:photos|photography)|book of (?:poems|photography|recipes|essays|short stories)|poems and illustrations|poetry chapbook|collection of (?:my poems|original poems)|educational book for children|cooking (?:guide|book)|cooking at home|publication of my memoir|my life story in (?:a|this) book|illustrated poetry collection|primer poemario|recueil de (?:poèmes|poésie)|livre pour enfants)\b", "Identified standalone literary or nonfiction publication"),
("Photography", r"\b(?:series of (?:my |large )?(?:photographs|portraits|photographic prints)|exhibition of (?:my |large )?(?:photographs|portraits)|photograph and document|photo exhibition|photos of (?:the|my|our) (?:city|villages?|region|country)|book of (?:my )?photographs|camera and lenses|collect (?:digital |analog )?portraits|capture their portraits|portrait photography project|photographer to travel|darkroom (?:printing|project)|traditional film photography)\b", "Identified photography or photography equipment"),
("Theater", r"\b(?:stage our (?:show|performance|play|musical)|stage my (?:show|performance|play|musical)|a live performance of|tour our (?:play|show|performance)|new stage (?:show|production)|stage adaptation|funding (?:staging|rehearsal)|financial support for our show|character comedy show|stand.up comedy show|produce the play|puppet theatre|puppet theater|puppet performance|black.box theater|shakespeare in the park|theatre school|sharing the stage|théâtre musical|compagnie de théâtre|obra de teatro)\b", "Identified stage production"),
("Crafts", r"\b(?:furniture maker|woodworking shop|handmade (?:knitwear|candles|soaps|leather goods)|handcrafted leather|ceramics studio|ceramic kiln|firing (?:my|our) pottery|hand spinning|hand dyed fabric|hand dyed yarn|pottery wheel|artisan (?:soaps|candles)|leather accessories|upholstered furniture|furniture restoration|restoring (?:a|this) loom|hand weav(?:e|ing)|pottery in (?:my|our) studio)\b", "Identified physical craft, production equipment or workshop"),
("Food", r"\b(?:farm fresh (?:greens|vegetables|chicken|eggs)|fresh baked bread|organic (?:bakery|coffee|cafe|chocolate)|our own (?:coffee shop|bakery|restaurant)|know where your food comes from|small family farm|family run (?:cafe|bakery|restaurant)|new (?:barbecue|bbq) business|coffee roastery|new line of (?:hot sauces|coffee|teas|baked goods)|launch (?:our|my) (?:cafe|food truck|restaurant)|local (?:farmers market|farmer's market)|marketing (?:our|my) bakery|import (?:green coffee|roasted coffee|organic tea)|brewing (?:our|my) (?:first |own )?beer|our new brewpub|community brewpub|brewing equipment|espresso machine|wood.fired pizzas?|farm (?:produce|activities)|freeze.dried food|local meat|cold.press(?:ed)? juice)\b", "Identified restaurant, grocery or farm offer"),
("Technology", r"\b(?:smart power strip|smart light bulbs|smart light switches|rechargeable led|smart security system|weather sensors|solar powered irrigation|home weather|electric bike conversion|electric motor for bikes|real.time air quality|smart home security|vinyl record player|turntable amplifier|wireless network router|wifi antenna|dash cam|wireless remote control|desktop 3d printer|3d scanner|recumbent bicycle|adaptive hearing technology|noise.cancel(?:ling|ing) headphones)\b", "Identified consumer electronics, energy or communications device"),
("Design", r"\b(?:foam mattress|recycled backpack|modular backpack|portable luggage|carry.on luggage|reusable carrier bag|compact cutting board|portable picnic table|classic leather bag|laptop backpack|vegan wallet|waterproof phone case|camera lens cap|camera tripod adapter|studio lighting kit|outdoor solar lantern|rechargeable camping lantern|removable bike rack|bicycle trailer|lightweight bike frame|titanium bike frame|bicycle handlebar grip|portable clothes rack|foldable storage|wooden bookshelf|wall mounted cabinet|fold.away desk)\b", "Identified physical household, cycling or travel product"),
("Fashion", r"\b(?:modern tailored suits|fashion brand offering|launch (?:our|my) (?:fashion|clothing) brand|casual apparel|garments made of|linen clothing|upcycled clothing|silk (?:dresses|shirts|scarves)|vegetable.tanned leather|printed scarves|ethical fashion label|made.to.order shoes|handmade silk|work boots|medical scrubs|nursing clothes|equity in fashion|pattern for (?:a dress|a shirt)|handcrafted (?:bags|rings|necklaces)|sterling silver rings|ethical jewellery|line of earrings)\b", "Identified apparel, accessories or jewelry"),
]
rules = [(cat, re.compile(expr, re.I), desc) for cat, expr, desc in rules]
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
        for cat, rule, desc in rules:
            if cat.casefold()!=category.casefold(): continue
            if (match:=rule.search(pitch)) and re.search(r"\b(?:help|support|fund\w*|we (?:will|are|want)|this (?:project|campaign)|our|my|creat\w*|open\w*|produc\w*|record\w*|launch\w*|publish\w*|releas\w*|build\w*|start\w*|mak\w*|showcas\w*|print\w*|bring\w*)\b", pitch, re.I):
                possible[i]=(nt,np,route,{"platform":"Kickstarter","native_id":i,"launch_utc":day,"canonical_url":url,"archive_member":member,"source_csv_line":position,"title":title,"pitch":pitch,"category":category,"rule":desc,"match":match.group(),"status":"exclude_out_of_scope"})
                break
out=[v for i,(t,b,r,v) in possible.items() if titles[t]==blurbs[b]==routes[r]=={i}]
for v in sorted(out,key=lambda v:v["native_id"]): print(json.dumps(v,ensure_ascii=False))
print(json.dumps({"pending_all_years":len(pending),"prior_guard_native_ids":len(ids),"prior_guard_routes":len(old_routes),"valid_new":len(out),"conflicts_or_aliases_held":len(possible)-len(out),"by_offer":dict(Counter(v["rule"] for v in out))}),file=sys.stderr)
