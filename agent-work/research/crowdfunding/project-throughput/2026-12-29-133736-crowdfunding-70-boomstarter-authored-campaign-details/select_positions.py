"""Select unused Common Crawl captures of exactly identified, still open launches."""
from collections import defaultdict
from pathlib import Path
import json
from native_archive import route
from urllib.parse import urlsplit

root=Path(__file__).parent
repo=root.parent
roster={r["native_id"]:r for r in map(json.loads,(root/"adjudication-roster.ndjson").open())}
by_route=defaultdict(set)
for ident,r in roster.items():
    by_route[route(r["canonical_url"])].add(ident)
history=(108,110,111,113,115,116,117,121)
used=set()
previous_story=set()
def identity(r):
    return r["filename"],str(r["offset"])
for b in history:
    for name in ("originals.ndjson","success-originals.ndjson"):
        f=repo/f"batch{b}"/name
        if not f.exists():
            continue
        for r in map(json.loads,f.open()):
            used.add(identity(r))
            if r.get("status")=="ready_to_review" and r.get("story_chars",0)>100 and r.get("native_id")==r["expected_native_id"]:
                previous_story.add(r["native_id"])

best={}
for iteration in history:
    for f in (repo/f"batch{iteration}").glob("*index*/*.ndjson"):
        for r in map(json.loads,f.open()):
            u=urlsplit(r["url"])
            key=route(r["url"])
            if u.query or u.fragment or len(by_route[key])!=1 or str(r.get("status"))!="200":
                continue
            if r.get("mime-detected",r.get("mime")) not in {"text/html","application/xhtml+xml"} or identity(r) in used:
                continue
            i=next(iter(by_route[key]))
            if i in previous_story or roster[i]["current_hold"] not in {"creator_short_text_insufficient_or_conflicting","tabletop_mixed_or_alias_recheck"}:
                continue
            best[i]=max(best.get(i,r),r,key=lambda x:(int(x["length"]),x["capture_timestamp"]))
positions=root/"original-index"/"positions.ndjson"
positions.parent.mkdir(exist_ok=True)
with positions.open("w") as data,(root/"original-roster.ndjson").open("w") as linked:
    for i,r in sorted(best.items()):
        r=dict(r,expected_native_id=i,route=route(r["url"]))
        print(json.dumps(r),file=data)
        print(json.dumps({"route":r["route"],"native_id":i}),file=linked)
print(len(best),"unused indexed positions, without previously matched substantial narratives")
