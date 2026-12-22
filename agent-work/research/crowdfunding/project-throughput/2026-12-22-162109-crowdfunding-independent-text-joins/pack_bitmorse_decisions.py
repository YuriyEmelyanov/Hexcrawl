"""Prepare native decisions by UTC launch year and a reproducible manifest of held rows."""
from collections import defaultdict, Counter
import gzip
import json
from pathlib import Path
import sqlite3

root=Path(__file__).parent
d=json.loads((root/"bitmorse-native-new-candidates.json").read_text())
manual={3,4,9,11,19,21,23,65,88,98,108,160,180,210,259,285,307,517,523,527,536,575,585,597,607,613,621,622,627,645,648,658,668,669,678,696,704,707,713,716,717,742,753,762,773,793,845,846,850,851,852,853,859}
early_pending={}
for fragment in "abcd":
    earlier=json.loads((root/f"1621-purpose-{fragment}.json").read_text())
    for item in earlier["pending"]:
        early_pending[item["native_id"]]=item["basis"]
evidence=json.loads((root/"1621-creator-specific-media.json").read_text())
previous_holds={4,5,6,9,10,14,17,19,22,36,37,43,59,80,84,96,99,102,104,111}
for i,r in enumerate(evidence["rows"]):
    if i in previous_holds:early_pending[r["native_id"]]="Previously unresolved mixed or under-described native pitch."
for r in evidence["pending"]:early_pending[r["native_id"]]=r["basis"]
db=sqlite3.connect(root/"1621-creator-cache.sqlite")
gate={}
for r in d["rows"]:
    key=r["native_id"]
    if key not in early_pending:continue
    values=db.execute("SELECT DISTINCT pitch FROM archives WHERE k=?",(key,)).fetchall()
    if any(v==d["audit"][str(key)] for (v,) in values):gate[key]=early_pending[key]

ranges=((2010,2017),(2018,2019),(2020,2020),(2021,2022))
for first,last in ranges:
    rows=[]
    pending=[r for r in d["pending"] if first<=int(r[2])<=last]
    for i,r in enumerate(d["rows"]):
        if not first<=r["launch_year"]<=last:continue
        if i in manual or r["native_id"] in gate:
            pending.append([r["native_id"],r["source_locator"]["physical_csv_line"],str(r["launch_year"]),"independent_review_required_for_ambiguous_mixed_or_relaunch_offer"])
        else:
            rows.append(r)
    stem=f"bitmorse-native-{first}-{last}"
    refs=[]
    for start in range(0,len(pending),4500):
        part=pending[start:start+4500]
        dest=root/f"{stem}-pending-{start//4500:02}.json.gz"
        body=json.dumps({"fields":["native_id","source_csv_physical_line","utc_launch_year","reason"],"source":d["source"],"rows":part},separators=(",",":")).encode()
        dest.write_bytes(gzip.compress(body,mtime=0))
        refs.append({"filename":dest.name,"records":len(part)})
    counts=Counter(r[-1] for r in pending)
    (root/f"{stem}-review.json").write_text(json.dumps({"rows":rows,"unresolved_count":len(pending),"pending_counts":counts,"pending_parts":refs},ensure_ascii=False))
    print(first,last,len(rows),len(pending),len(refs),counts)
