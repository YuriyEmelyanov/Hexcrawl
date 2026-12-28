"""Find unresolved author statements linking campaign funding to a physical purchase or service."""
import gzip
import json
from pathlib import Path
import sys

from boomstarter_scoped_procurement import CAUSE, MIXED, PURCHASE, review

local = Path(sys.argv[1])
cache = json.load(gzip.open(local/"prior-replay-cache.json.gz","rt"))
legacy = json.load(gzip.open(local/"legacy-other-credited-native.json.gz","rt"))
used = {str(n) for k,n in cache["native_keys"] if k=="Boomstarter"} | set(map(str,legacy.get("Boomstarter",[])))
selected = {}
for path in map(Path,sys.argv[2:]):
    for index,row in enumerate(map(json.loads,path.open()),1):
        native = str(row.get("native_id") or "")
        if not native or native in used or row.get("reason")!="offer_still_insufficient" or not row.get("positive_launch_witness"):
            continue
        story=review.norm(row.get("story") or "")
        header = " ".join((review.norm(row.get("title")),review.norm(row.get("pitch"))))
        if len(story)<225 or MIXED.search(header+" "+story) or review.SCOPE.search(story):
            continue
        for anchor in CAUSE.finditer(story):
            start,end=max(0,anchor.start()-18),min(len(story),anchor.end()+200)
            window=story[start:end]
            if not PURCHASE.search(window):
                continue
            pieces=selected.setdefault(native,{"sources":{},"title":row["title"],"pitch":row["pitch"]})["sources"]
            key=row["archive_url"]+" "+row["source_sha256"]
            source=pieces.setdefault(key,{**{k:row.get(k) for k in (
                "platform","native_id","title","canonical_url","archive_url","source_sha256",
                "positive_launch_witness","outcome_evidence"
            )},"source_path":str(path),"frame_row":index,"funding_windows":[]})
            source["funding_windows"].append(window)
with (local/"boomstarter-procurement-candidates.ndjson").open("w") as stream:
    for position,(native,row) in enumerate(sorted(selected.items(),key=lambda x:int(x[0]))):
        print(json.dumps({"position":position,"native_id":native,**row},ensure_ascii=False),file=stream)
print(len(selected))
