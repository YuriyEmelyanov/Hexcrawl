import hashlib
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
# The offer phrase must appear in a pledge request or direct description.
offer = r"(?:\b(?:fund|support|back|finance|complete|publish|print|record|release|produce|shoot|film|build|open|launch|create|make|bring|start|finish|manufacture|develop)(?:ing|e[ds]|s)?\s+|\b(?:this is|we present|we offer|we are offering|we want to launch|introducing|pre.order)\s+)"
rules = {
    "music recording": r"(?:our|my|their|his|her|the band.s)\s+(?:(?:first|second|third|fourth|fifth|next|new|debut|upcoming|latest|full.length|solo|studio|self.titled|independent|christmas|original|jazz|blues|folk|classical|vinyl|instrumental|acoustic|gospel|rock|punk|country|solo piano|live|hip.hop|sophomore|long.awaited)\s+){0,4}(?:album|ep|cd|recording)\b",
    "identified film": r"(?:(?:our|my|a|the|this)\s+)(?:(?:first|short|feature.length|student|independent|animated|narrative|documentary|experimental|comedy|fiction|debut|final|thesis|graduation|original|award.winning|historical|travel|environmental|new|next|biographical)\s+){0,4}(?:documentary|short film|feature film|music video)\b",
    "food establishment": r"(?:our|my|a|this|the first|the)\s+(?:(?:first|new|own|mobile|family|local|vegan|artisanal|farm.to.table|craft|community|organic)\s+){0,4}(?:food truck|restaurant|bakery|coffee shop|taproom|microbrewery|brewpub|food cart|coffee roastery|cupcake shop|ice cream shop)\b",
    "apparel or household product": r"(?:our|my|a|the|this)\s+(?:(?:new|first|unique|eco.friendly|own|handmade|sustainable|custom|handcrafted|designer|organic|natural|limited.edition|innovative|patent.pending|compact|best|portable)\s+){0,4}(?:clothing line|skincare line|skin care line|wristwatch|tote bag|coffee brewer|reusable water bottle|fountain pen|shirt collection|shoe collection|jewelry collection|soap collection|candle collection|shoe brand|clothing brand|handbag line|coffee grinder|espresso machine|wooden furniture)\b",
    "specific authored nonfiction": r"(?:(?:our|my|a|the|this)\s+)(?:(?:first|new|updated|illustrated|handmade|debut|second|upcoming|educational)\s+){0,4}(?:cookbook|memoir|poetry collection|poetry chapbook|travel photo book|book of poems|book of recipes|recipe book|photography book|photo book|children.s picture book|autobiography)\b",
    "physical performance": r"(?:our|my|a|the|this)\s+(?:(?:first|new|debut|annual|live|community|school|original|regional|local|national|international|small|upcoming)\s+){0,4}(?:dance performance|dance festival|jazz festival|music festival|theatre production|theater production|symphony concert|choir concert|art exhibition|solo exhibition|art gallery|public mural)\b",
}
patterns = {kind: re.compile(offer+phrase, re.I) for kind,phrase in rules.items()}
hold = re.compile(r"\b(?:rpg\w*|table.?top|games?|gaming|ttrpg|jdr|jeu\w*|juegos?|rollenspiel|m[oö]rk\s*borg|knave|shadowdark|hex\w*|dungeons?|d&d|dnd|maps?|mapping|dice|characters?|board.?game\w*|fantasy|lore|adventures?|r[eé]launch\w*|re.launch\w*|role.?play\w*|visual novels?|playtest\w*|beta access|collectible cards?|bonus rules|interactive|miniatures?|worldbuilding|players?|also includes?|stretch goals?|inspired by|(?:failed|cancelled|canceled) (?:first|previous) campaign)\b",re.I)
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
        if not nt or len(np.split())<10 or nt==np or hold.search(title+" "+pitch+" "+(row["profile_blurb"] or "")): continue
        found = [(kind,m.group()) for kind,pattern in patterns.items() if (m:=pattern.search(pitch))]
        if len(found)!=1: continue
        kind,match=found[0]
        possible[i] = (nt, np, route, {"platform": "Kickstarter", "native_id": i,
            "launch_utc": day, "canonical_url": url, "archive_member": member,
            "source_csv_line": position, "title": title, "pitch": pitch,
            "category": row["category_parent_name"] or row["category_name"],"rule":kind,"match":match,
            "status":"exclude_out_of_scope"})
out = [row for i, (t, b, r, row) in possible.items() if titles[t] == blurbs[b] == routes[r] == {i}]
for row in sorted(out, key=lambda x:x["native_id"]):
    print(json.dumps(row, ensure_ascii=False))
print(json.dumps({"eligible":len(out),"prior_native_ids":len(ids),"prior_routes":len(old_routes),
                  "alias_hold":len(possible)-len(out),"groups":Counter((r["launch_utc"][:4]<"2019",r["rule"]) for r in [])}),file=sys.stderr)
