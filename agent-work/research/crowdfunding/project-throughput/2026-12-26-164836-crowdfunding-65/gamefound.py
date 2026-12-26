"""Find new Gamefound decisions in the native 2025–26 archive with dated launches."""
import gzip
import json
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

root = Path(sys.argv[1])
batch = root/"project-throughput/2026-12-20-212016-kickstarter-continuation-gamefound-2024-2026-native-archive-b"
source = batch/"gamefound-pass-all-withheld.json.gz"
original = json.load(gzip.open(source))
guard_ids=set()
guard_routes=set()

def route(value):
    path=urlsplit(value).path.strip("/").split("/")
    if len(path)>3 and path[1]=="projects":
        path=path[1:]
    return "/"+"/".join(path[:3]).lower() if len(path)>=3 and path[0]=="projects" else ""

def guard(obj, gamefound=False):
    if isinstance(obj, dict):
        from_platform = gamefound or str(obj.get("platform","")).lower()=="gamefound"
        for key in ("canonical_url","campaign_url","source_url","url","native_route","verified_first_party_route","project_url"):
            address=obj.get(key)
            if isinstance(address,str) and (from_platform or "gamefound.com" in address):
                if r:=route(address):
                    guard_routes.add(r)
                    from_platform=True
        if from_platform:
            for key in ("native_id","project_id","id","projectID"):
                n=str(obj.get(key,""))
                if n.isdigit(): guard_ids.add(int(n))
        for value in obj.values():
            if isinstance(value,(dict,list)): guard(value,from_platform)
    if isinstance(obj, list):
        for value in obj:
            if isinstance(value,(dict,list)): guard(value,gamefound)

for path in sorted(root.rglob("*")):
    if path.suffix not in {".json",".ndjson"}: continue
    if not re.search(r"decisions|verdict|reviewed|included|\.ndjson$",path.name,re.I): continue
    dat=path.read_text()
    if "gamefound" not in dat.lower(): continue
    if path.suffix==".json":
        guard(json.loads(dat),bool(re.search("gamefound",path.name,re.I) and re.search("(decisions|verdicts)",path.name)))
    else:
        for line in dat.strip("\n").split("\n"):
            if line: guard(json.loads(line),bool(re.search("gamefound",path.name,re.I)))
for path in root.rglob("*gamefound*.gz"):
    if "withheld" in path.name: continue
    dat=gzip.open(path,"rt").read()
    if path.name.endswith(".jsonl.gz"):
        for l in dat.strip("\n").split("\n"):
            guard(json.loads(l),True)
    else:
        guard(json.loads(dat),True)

known_ids = Counter((r.get("project") or {}).get("projectID") for r in original)
known_routes = Counter(r.get("native_route") for r in original)
forms = re.compile(r"\b(?:trick.taking|roll.and.write|flip.and.write|chess|miniature wargame|tactical wargames?|card battler|deck.building card game|card game|board game|deck.building game|boardgame|worker placement|dice tray|card trays|miniature display case|board game storage|gaming table|sleeves for|game tables)\b",re.I)
hold = re.compile(r"\b(?:hexcrawl\w*|hex.crawl\w*|hex map|hexagonal|regional map|overland|sandbox|trpg|rpg\w*|role.?play\w*|tabletop role|modular terrain|crawl\w*|battle ?maps?|dungeons and dragons|d&d|dnd|5e|pathfinder|shadowdark|fantasy grounds|foundry vtt|travel rules|map.?making|second campaign|rel(?:aunch|aunched))\b",re.I)
by_year=Counter()
for r in original:
    data=r.get("project") or {}
    n=data.get("projectID")
    day=data.get("campaignStart") or ""
    url=r.get("native_route")
    title=data.get("name") or ""
    pitch=data.get("shortDescription") or ""
    if r["status"]!="U:unestablished_affirmative_campaign_type" or not day or n is None:
        continue
    if n in guard_ids or url in guard_routes or known_ids[n]!=1 or known_routes[url]!=1:
        continue
    if hold.search(title+" "+pitch) or not (hit:=forms.search(pitch)):
        continue
    by_year[day[:4]]+=1
    print(json.dumps({"platform":"Gamefound","native_id":n,"canonical_url":"https://gamefound.com/en"+url,"launch_utc":day,"title":title,"pitch":pitch,"source_ref":"agent-work/research/crowdfunding/"+source.relative_to(root).as_posix(),"capture":r["capture"],"match":hit.group(),"status":"exclude_distinct_non_target_format"},ensure_ascii=False))
print(json.dumps({"native_guard":len(guard_ids),"route_guard":len(guard_routes),"results_by_year":dict(by_year)}),file=sys.stderr)
