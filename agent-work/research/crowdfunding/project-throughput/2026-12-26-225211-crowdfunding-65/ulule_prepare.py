import gzip, hashlib, json, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit
root=Path(sys.argv[1])
repair=Path(sys.argv[4]) if len(sys.argv)>4 else None
if repair is None:
    known_repairs=sorted(root.glob("project-throughput/*/hold-repair.json"))
else:
    known_repairs=[repair]
replaced={}
for evidence in known_repairs:
    record=json.loads(evidence.read_text())
    repaired=evidence.with_name(record["repair_object"])
    with repaired.open() as file:
        repaired_rows=[json.loads(line) for line in file]
    if len(repaired_rows)!=record["rows_restored"]:
        raise ValueError(f"Incomplete hold repair at {evidence}")
    replaced.update(record["replaced_artifact_sha256"])
    if repair is not None:
        manual_repaired_rows=repaired_rows
guard=set()
routes=set()
def note(r):
    if isinstance(r,list):
        for x in r: note(x)
    elif isinstance(r,dict):
        for key in r.get("keys",[]) if isinstance(r.get("keys"),list) else []:
            if isinstance(key,str) and key.startswith("Ulule:"): guard.add(key[6:])
        u=r.get("canonical_url") or r.get("url") or r.get("source_url") or ""
        if isinstance(u,str) and re.search(r"https?://(?:[\w-]+\.)?ulule\.com/",u) or str(r.get("platform","")).lower()=="ulule":
            nid=r.get("native_id") or r.get("id")
            if nid is not None: guard.add(str(nid))
            rpath=r.get("native_route") or (urlsplit(u).path.strip("/") if u else "")
            if rpath: routes.add(rpath.strip("/"))
        for k,v in r.items():
            if k=="Ulule" and isinstance(v,list): guard.update(str(x) for x in v if str(x).isdigit())
            if isinstance(v,(dict,list)): note(v)
if repair is not None:
    note(manual_repaired_rows)
for p in sorted(root.rglob("*")):
    replaced_digest=replaced.get(p.relative_to(root).as_posix())
    if replaced_digest is not None:
        if hashlib.sha256(p.read_bytes()).hexdigest()!=replaced_digest:
            raise ValueError(f"Unexpected digest for replaced hold file {p}")
        continue
    if p.suffix not in {".json",".ndjson"}: continue
    data=p.read_text()
    if not re.search("ulule",data,re.I): continue
    try: note(json.loads(data))
    except ValueError:
        if p.suffix==".ndjson":
            for line in data.split("\n"):
                if line.strip(): note(json.loads(line))
for p in root.rglob("early-platforms-results.json.gz"):
    note(json.loads(gzip.decompress(p.read_bytes())))
seen=defaultdict(set)
aliases=defaultdict(set)
best={}
def norm(s): return " ".join(re.findall(r"[^\W_]+",unicodedata.normalize("NFKC",s.casefold())))
for p in sorted(root.rglob("*offsets*.json.gz")):
    if "ulule" not in p.name: continue
    pages=json.loads(gzip.decompress(p.read_bytes()))
    for page in pages if isinstance(pages,list) else [pages]:
        for r in page.get("projects",[]):
            i,day,slug,u=r.get("id"),r.get("date_start") or "",r.get("slug"),r.get("absolute_url") or ""
            if not isinstance(i,int) or not "2010-01-01"<=day<"2026-12-04" or not slug or urlsplit(u).path.strip("/")!=slug or r.get("finished") is not True:
                continue
            seen[i].add((day,slug));aliases["route",slug].add(i)
            lang=r.get("lang") or "fr"
            title=r.get("name_"+lang) or r.get("name_fr") or r.get("name_en") or ""
            pitch=r.get("subtitle_"+lang) or r.get("subtitle_fr") or r.get("subtitle_en") or ""
            if not title or not pitch: continue
            nt,np=norm(title),norm(pitch)
            aliases["pair",nt,np].add(i)
            if len(np.split())>=6: aliases["pitch",np].add(i)
            if i not in best or len(pitch)>len(best[i]["pitch"]):
                best[i]={"platform":"Ulule","native_id":i,"launch_utc":day,"canonical_url":u,"title":title,"pitch":pitch,"archive":"agent-work/research/crowdfunding/"+p.relative_to(root).as_posix(),"offset":page.get("meta",{}).get("offset"),"slug":slug}
bad={i for ids in aliases.values() if len(ids)>1 for i in ids}
hold=re.compile(r"\b(?:games?|gaming|jdr|ttrpg|rpg|rôlist\w*|jeux?|joueurs?|hex\w*|dungeons?|donjons?|cartograph\w*|sc[eé]narios?|atlas|figurines?|sandbox|fantasy|fantastique|aventure|cartes?|univers|créatures?|animateur\w*)\b",re.I)
eligible=[]
for i,row in best.items():
    text=row["title"]+" "+row["pitch"]
    if str(i) in guard or row["slug"] in routes or i in bad or len(seen[i])!=1 or not 5<=len(norm(row["pitch"]).split())<10 or hold.search(text): continue
    eligible.append(row)
eligible.sort(key=lambda r: hashlib.sha256(f"65-ulule-specific:{r['native_id']}".encode()).digest())
for r in eligible[int(sys.argv[2]):int(sys.argv[3])]: print(json.dumps(r,ensure_ascii=False))
print(json.dumps({"guard_ids":len(guard),"guard_routes":len(routes),"archive_ids":len(seen),"guard_in_archive":sum(str(i) in guard or any(s in routes for d,s in group) for i,group in seen.items()),"eligible":len(eligible),"alias_hold":len(bad)}),file=sys.stderr)
