"""Rebuild the known Ulule universe from the pinned first-party catalogue archive."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
import gzip, hashlib, json, re, unicodedata

def normal(s):
    return " ".join(re.findall(r"[^\W_]+",unicodedata.normalize("NFKC",s or "").casefold()))

def at(s):
    d=datetime.fromisoformat(s)
    if d.tzinfo is None:raise ValueError(s)
    return d.astimezone(timezone.utc)

p=Path(__file__).parent
sources=json.loads((p/"population-sources.json").read_text())
seen=defaultdict(set)
routes=defaultdict(set)
words=defaultdict(set)
chosen={}
for ref, sha in sources.items():
    f=Path("batch70")/ref.replace("/","__")
    if not f.exists():f=p/ref.replace("/","__")
    body=f.read_bytes()
    if sha:assert hashlib.sha256(body).hexdigest()==sha,ref
    pages=json.loads(gzip.decompress(body))
    for page in pages if isinstance(pages,list) else [pages]:
        for row in page.get("projects",[]):
            i,slug,started=row.get("id"),row.get("slug"),row.get("date_start")
            route=urlsplit(row.get("absolute_url") or row.get("url") or "").path.rstrip("/").rsplit("/",1)[-1]
            if not isinstance(i,int) or not slug or route!=slug or not started or row.get("finished") is not True:continue
            d=at(started).isoformat()
            if not "2010-01-01"<=d<"2026-12-04":continue
            seen[i].add((d,slug))
            routes[slug].add(i)
            lang=row.get("lang") or "fr"
            title=row.get("name_"+lang) or row.get("title") or row.get("name_fr") or row.get("name_en") or ""
            pitch=row.get("subtitle_"+lang) or row.get("subtitle") or row.get("subtitle_fr") or row.get("subtitle_en") or ""
            if normal(title) and normal(pitch):words[normal(title), normal(pitch)].add(i)
            if i not in chosen or len(pitch)>len(chosen[i]["pitch"]):
                chosen[i]={"platform":"Ulule","native_id":i,"launch_utc":d,"canonical_url":row.get("absolute_url") or row.get("url"),"title":title,"pitch":pitch,"archive":ref,"offset":page["meta"]["offset"],"route":slug}
aliases={n for vals in (*routes.values(),*words.values()) if len(vals)>1 for n in vals}
universe={i:v for i,v in chosen.items() if i not in aliases and len(seen[i])==1}
adds=json.loads((p/"population-additions.json").read_text())
new={x["native_id"]:x for x in adds}
assert len(new)==29
stats={"packs":len(sources),"archived_union":len(universe),"expected_union":58411,"aliases_held":len(aliases),"date_or_route_conflicts":sum(len(v)>1 for v in seen.values()),"late_additions":len(new),"overlap_late_additions":len(set(new)&set(universe))}
print(stats)
(p/"population-replay-audit.json").write_text(json.dumps(stats,indent=2)+"\n")
if len(universe)==58411 and not (set(new)&set(universe)):
    universe.update(new)
    with gzip.open(p/"population-rebuilt.ndjson.gz","wt") as f:
        for i,row in sorted(universe.items()):f.write(json.dumps(row,ensure_ascii=False)+"\n")
