"""Probe the lead chunk of listed public archives for new creator-offer text."""
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen
import zlib

root=Path("batch70")
html=(root/"next13/webrobots-index.html").read_text()
archive_url="https://webrobots.io/kickstarter-datasets/"
wanted=["2018-05-17","2018-09","2019-04","2020-03","2022-01","2024-06","2026-09-10","2026-11-16"]
links=list(dict.fromkeys(re.findall(r'https?[^"<> ]+Kickstarter[^"<> ]+json\.gz',html)))
queue=[next(x for x in links if "Kickstarter_"+d in x) for d in wanted]
known = {}
for src in ("next8/residual.ndjson","restore/web-residual.ndjson","last/joined-residual.ndjson"):
    for row in map(json.loads,(root/src).open()):
        known.setdefault(row["native_id"],set()).add(row.get("pitch") or "")
done = set()
for p in (root/"next13/kickstarter-funded-activity-decisions.ndjson",):
    done.update(row["native_id"] for row in map(json.loads,p.open()))
def probe(address):
    answer={"url":address,"range":"bytes=0-2097151"}
    try:
        req=Request(address,headers={"Range":answer["range"]})
        with urlopen(req, timeout=16) as r:
            answer.update(status=r.status,returned_range=r.headers.get("Content-Range"))
            if not (r.status == 206 and r.headers.get("Content-Range","").startswith("bytes 0-2097151/")):
                return answer
            body=r.read(2097152)
        text=zlib.decompressobj(31).decompress(body).decode("utf-8",errors="ignore")
        counts=Counter()
        for line in text.split("\n")[:-1]:
            row=json.loads(line)
            data=row.get("data") or row
            if not isinstance(data,dict):
                continue
            for rec in data.get("projects") or [data]:
                id=rec.get("id")
                pitch=(rec.get("blurb") or "").strip()
                if not id:
                    continue
                counts["row_samples"]+=1
                counts["nonempty_pitch"]+=bool(pitch)
                if id in done:
                    continue
                if id in known and len(pitch.split())>=6:
                    counts["matches_pending_id"]+=1
                    if pitch not in known[id]:
                        counts["new_creator_pitch_for_known_pending_id"]+=1
        answer["sample_counts"]=counts
        return answer
    except Exception as e:
        return dict(answer,error=str(e))
with ThreadPoolExecutor(max_workers=8) as p:
    results=list(p.map(probe,queue))
output={"index":archive_url,"probe":"first 2 MiB per archive; no extrapolation on sorted sources","results":results}
(root/"next14/snapshot-samples.json").write_text(json.dumps(output,indent=2)+"\n")
print(json.dumps(output))
