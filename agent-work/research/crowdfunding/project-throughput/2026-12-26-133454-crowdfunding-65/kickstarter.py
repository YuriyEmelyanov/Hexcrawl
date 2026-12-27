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
 ("Film & Video",r"\b(?:documentary (?:film|series)|short (?:student |animated |drama |comedy )?film|feature.length (?:film|documentary)|film festival|documentary about|film about|film follows|animated (?:short|feature)|independent film|feature film)\b","Creator states a bounded screen production or film event"),
 ("Music",r"\b(?:recording studio|vinyl pressing|vinyl release|studio album|full.length album|debut album|acoustic album|recording an album|music festival|concert series|music video|physical cd)\b","Creator states a music recording or public music event"),
 ("Food",r"\b(?:food truck|coffee (?:roasting|roastery|shop)|bakery|cheese making|restaurant|homebrewing|farmers market|community garden|community supported agriculture|organic farm|farm to table|spice blends|hot sauce)\b","Creator states a specific food venue, product or agriculture offer"),
 ("Theater",r"\b(?:theatre festival|theater festival|theatrical production|stage production|stage play|one.woman show|one.man show|shakespeare festival|musical production|debut play|comedy club|dance performance)\b","Creator states a specified performance or stage venue"),
 ("Fashion",r"\b(?:clothing (?:line|collection|brand)|apparel line|fashion collection|fashion show|handmade (?:leather |silver |gold )?(?:jewellery|jewelry|shoes|clothing)|leather handbags|handmade belts|line of (?:shirts|t shirts|t-shirts|clothing))\b","Creator states a physical apparel, wearables or fashion offer"),
 ("Photography",r"\b(?:photo book|photobook|photography book|book of photographs|photography exhibition|photography project|photographic exhibition|portrait series)\b","Creator states a named photography project or deliverable"),
 ("Publishing",r"\b(?:cookbook|cook book|cookery book|memoir|poetry collection|poetry book|book of poems|book of recipes|picture book for (?:kids|children)|children.s picture book|historical biography)\b","Creator states an identified literary or nonfiction publication"),
 ("Art",r"\b(?:solo exhibition|art exhibition|gallery exhibition|public art installation|sculpture installation|mural painting|paint a mural|metal sculpture|bronze sculpture)\b","Creator states a physical art object, installation or exhibition"),
 ("Dance",r"\b(?:dance performance|dance festival|dance recital|dance theater|dance theatre|dance class|dance classes|ballroom competition|dance competition)\b","Creator states a dance production, lesson or event"),
 ("Crafts",r"\b(?:ceramics studio|pottery studio|handmade candles|handmade soap|handcrafted soap|natural soap|handmade wooden furniture|knitting workshop|woodworking studio|cutting boards)\b","Creator states a physical craft product or craft activity"),
 ("Journalism",r"\b(?:journalism (?:website|project)|local news website|documentary (?:film|series)|news coverage|print newspaper|community newspaper|investigative reporting)\b","Creator states a journalism or documentary publication"),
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
            if (match:=rule.search(pitch)) and re.search(r"\b(?:help|support|fund\w*|creat\w*|open\w*|produc\w*|record\w*|launch\w*|publish\w*|releas\w*|build\w*|start\w*|mak\w*|showcas\w*|print\w*|bring\w*)\b", pitch, re.I):
                possible[i]=(nt,np,route,{"platform":"Kickstarter","native_id":i,"launch_utc":day,"canonical_url":url,"archive_member":member,"source_csv_line":position,"title":title,"pitch":pitch,"category":category,"rule":desc,"match":match.group(),"status":"exclude_out_of_scope"})
                break
out=[v for i,(t,b,r,v) in possible.items() if titles[t]==blurbs[b]==routes[r]=={i}]
for v in sorted(out,key=lambda v:v["native_id"]): print(json.dumps(v,ensure_ascii=False))
print(json.dumps({"pending_early":len(pending),"prior_guard_native_ids":len(ids),"prior_guard_routes":len(old_routes),"valid_new":len(out),"conflicts_or_aliases_held":len(possible)-len(out),"by_offer":dict(Counter(v["rule"] for v in out))}),file=sys.stderr)
