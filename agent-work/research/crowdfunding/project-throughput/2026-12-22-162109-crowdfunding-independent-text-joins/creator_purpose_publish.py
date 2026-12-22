"""Apply the recorded creator-text review decisions to a bounded segment."""
import argparse
from collections import defaultdict
import json
import sqlite3
from urllib.parse import urlsplit
from creator_cache import root
from review_join import normalize

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("start",type=int)
    parser.add_argument("end",type=int)
    parser.add_argument("output")
    parser.add_argument("--hold",default="")
    args=parser.parse_args()
    candidates=json.loads((root/"1621-creator-purpose-candidates.json").read_text())
    rows=candidates["rows"]
    audit=candidates["audit"]
    manual={int(j) for j in args.hold.split(",") if j}
    past={z["native_id"] for z in json.loads((root/"1621-reviewed-production.json").read_text())}
    past.update(z["native_id"] for z in json.loads((root/"1621-creator-local-language.json").read_text())["rows"])
    pitch_ids=defaultdict(set)
    title_ids=defaultdict(set)
    route_ids=defaultdict(set)
    db=sqlite3.connect(root/"1621-creator-cache.sqlite")
    for k,title,pitch,route in db.execute("SELECT k,title,pitch,route FROM archives"):
        if pitch:
            pitch_ids[normalize(pitch)].add(k)
        title_ids[normalize(title)].add(k)
        if route:
            route_ids[urlsplit(route).path].add(k)
    legacy=json.loads((root.parent/"dedup-source/x4.json").read_text())
    legacy_names={normalize(t["title"]) for t in legacy.values()}
    final=[];pending=[]
    for j in range(args.start,args.end):
        r=rows[j]
        k=r["native_id"]
        p=audit[str(k)]
        if k in past:continue
        reason=None
        if j in manual:reason="Manual review requires clearer funded format, regional context or relaunch identity."
        route=urlsplit(r.get("canonical_url") or "").path
        if (len(pitch_ids[normalize(p)])>1 or len(title_ids[normalize(r["title"])])>1
                or len(route_ids[route])>1 or route in legacy or normalize(r["title"]) in legacy_names):
            reason="Check same-title/source-text variant for a possible alias or relaunch."
        if reason:
            pending.append({**r,"basis":reason,"status":"pending","review_cursor_index":j})
            continue
        r["review_cursor_index"]=j
        final.append(r)
    (root/args.output).write_text(json.dumps({"rows":final,"pending":pending},ensure_ascii=False))
    print(len(final),len(pending))
if __name__=="__main__":
    main()
