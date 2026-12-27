"""Measure incremental texts in early archive prefixes against all earlier decisions and source variants."""
from collections import Counter, defaultdict
import gzip
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import sys
import time
from urllib.request import Request, urlopen
import zlib

from assemble_archive import archive_origin, normalize, parse_stamp
from reconcile import replay

root, out, previous = map(Path, sys.argv[1:4])
repo = root / "repo"
size = 8 * 1024 * 1024
html = (root / "next13/webrobots-index.html").read_text()
dates = ["2020-12-17","2021-01-21","2021-03-18","2021-04-15","2021-05-17","2021-07-15","2021-08-12","2021-09-16","2021-10-15","2021-11-19","2021-12-14","2022-02-10","2022-04-21"]
links = list(dict.fromkeys(re.findall(r'https?[^"<> ]+Kickstarter[^"<> ]+json\.gz', html)))
urls = [u for u in links if any("Kickstarter_"+d in u for d in dates)]
_, history = replay(repo, previous)
done = {n for p,n in history if p == 'Kickstarter'}
done.update(json.load(gzip.open(out/'legacy-credited-native.json.gz','rt')))
sources = [root / name for name in (
    "next8/residual.ndjson", "restore/web-residual.ndjson", "last/joined-residual.ndjson",
    "next15/variant-screen-input.ndjson", "next16/variant-screen-input.ndjson",
    "next30/archive/variant-screen-input.ndjson","next31/archive/variant-screen-input.ndjson",
    "next28/guarded-input.ndjson")]
old = defaultdict(set)
for path in sources:
    for row in map(json.loads,path.open()):
        native = row["native_id"]
        if native not in done:
            texts = [row.get("blurb"),row.get("pitch"),*row.get("alternate_offer_texts",[])]
            old[native].update(normalize(t) for t in texts if t)

def probe(url):
    begin = time.monotonic()
    answer = {"url":url,"range":f"bytes=0-{size-1}"}
    try:
        date = parse_stamp(url.split("Kickstarter_")[-1].split("T")[0]+"T00:00:00+00:00")
        with urlopen(Request(url,headers={"Range":answer["range"]}), timeout=20) as response:
            answer.update(http=response.status, content_range=response.headers.get("Content-Range"))
            if response.status != 206 or not answer["content_range"].startswith(f"bytes 0-{size-1}/"):
                return answer
            body = response.read(size)
        counts=Counter()
        touched=set()
        window=zlib.decompressobj(31).decompress(body).decode("utf-8",errors="strict")
        for line in window.split("\n")[:-1]:
            row = json.loads(line)
            packet = row.get("data") or row
            if not isinstance(packet,dict):
                continue
            for record in packet.get("projects") or [packet]:
                counts["raw_rows"]+=1
                match=archive_origin(record,date)
                if match is None:
                    continue
                native,*_=match
                if native in touched:
                    continue
                touched.add(native)
                counts["distinct_origin"]+=1
                if native in done:
                    counts["review_already_saved"]+=1
                    continue
                pitch=(record.get("blurb") or "").strip()
                title=(record.get("name") or "").strip()
                norm=normalize(pitch)
                if not title or norm==normalize(title) or len(norm.split()) < 6:
                    counts["insufficient_pitch"]+=1
                    continue
                if norm in old[native]:
                    counts["same_text"]+=1
                elif old[native]:
                    counts["alternative_pitch"]+=1
                else:
                    counts["outside_prior_local_text"]+=1
        answer["sample_counts"]=counts
        return answer
    except Exception as error:
        return dict(answer,error=str(error))
    finally:
        answer["seconds"]=round(time.monotonic()-begin,3)

with ThreadPoolExecutor(max_workers=8) as pool:
    results=list(pool.map(probe,urls))
result={"cutoff_by_snapshot":"UTC start of snapshot date in probe only", "requested_dates":dates,
        "decision_ids_replayed":len(done),"comparison_inputs":[str(p) for p in sources],
        "probe_limit":"Leading compressed range only. Sorted archive prefixes cannot establish full archive yield.",
        "results":results}
(out/"snapshot-fresh-probes.json").write_text(json.dumps(result,indent=2)+"\n")
print(json.dumps(result))
