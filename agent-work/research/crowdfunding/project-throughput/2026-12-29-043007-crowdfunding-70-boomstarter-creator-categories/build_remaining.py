"""Rejoin the Boomstarter residual to saved first-party source frames."""
import base64
import csv
import gzip
import json
from collections import defaultdict, Counter
from hashlib import sha256
from pathlib import Path
import re
from urllib.parse import urlsplit

out = Path(__file__).parent
repo = out.parent
older = repo / "batch77"
def read(path):
    if path.suffix==".gz":
        return gzip.open(path,"rt",encoding="utf-8")
    return path.open()
def route(url):
    return urlsplit(url).path.lower().removeprefix("/projects/").rstrip("/")
def title(value):
    return " ".join((value or "").split()).casefold().replace("ё","е")
reasons=dict(json.loads(gzip.decompress(base64.b64decode((older/"open-status.json.gz.b64").read_bytes()))))
done=set(json.loads((older/"credited-ids.json").read_text()))
historic=set(json.loads((older/"credit-ids.json").read_text()))
assert len(reasons)==3098 and not (reasons.keys() & (done|historic))
q={r["native_id"]:r for r in map(json.loads,(older/"queue.ndjson").read_text().splitlines()) if r["native_id"] in reasons}
assert q.keys()==reasons.keys()
sources=sorted((older/"source").glob("*original-campaign-holds-*.ndjson.gz"))
sources+=sorted((repo/"batch70").glob("*003021*original-campaign-holds-*.ndjson.gz"))
frames=defaultdict(list)
verified=[]
for path in sources:
    with read(path) as f:
        matched=0
        for line_num,s in enumerate(f,1):
            r=json.loads(s)
            i=int(r["native_id"])
            if i not in q or not r.get("pitch") or not r.get("canonical_url"):
                continue
            if route(r["canonical_url"])!=route(q[i]["canonical_url"]) or title(r["title"])!=title(q[i]["title"]):
                continue
            frames[i].append(dict(r,frame_file=path.name,frame_row=line_num))
            matched+=1
    verified.append({"file":path.name,"sha256":sha256(path.read_bytes()).hexdigest(),"matched_frames":matched})
with (out/"joined.ndjson").open("w") as f, (out/"original-pitches.tsv").open("w") as p:
    writer=csv.writer(p,delimiter="\t")
    for ident,row in q.items():
        rec=dict(row,prior_hold=reasons[ident],creator_frames=frames[ident])
        f.write(json.dumps(rec,ensure_ascii=False)+"\n")
        if frames[ident]:
            r=max(frames[ident],key=lambda x:len(x["pitch"]))
            writer.writerow([ident,r["title"],r["pitch"].replace("\n"," ")])
audit={"prior_exact_unique":len(historic)+len(done),"residual":len(q),"creator_frames":sum(map(len,frames.values())),
       "native_ids_with_creator_frames":sum(bool(v) for v in frames.values()),"sources":verified}
(out/"frame-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print({k:v for k,v in audit.items() if k!="sources"})
