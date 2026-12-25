"""Reviewed labels for the stable 120-campaign early residual slice."""
import json
from review_stock import root
records=list(map(json.loads,(root/'curated4-input.ndjson').open()))
manual={
 'defined clothing, fashion retail, show participation or personal goods':[1,2,4,8,9,10,12,13,14,17,18,19,20,21,22,23,24,25,26,27,28],
 'defined screen or video production':[32,33,35,39,42,43,45,46,49,53,54,55,56,58,59],
 'specific everyday product, exhibition or real physical conservation activity':[60,61,62,65,66,67,69,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88],
 'defined publication, documentary or local media offer':[90,91,95,96,97,98,99,101,102,103,106,107,108,110,111,113,114,115,116,118,119],
}
why={i:k for k,indices in manual.items() for i in indices}
assert len(records)==120 and len({r[0] for r in records})==120
out=[]
open_rows=[]
for i,row in enumerate(records):
 key,launch,source,index,url,day,title,cat,pitch,anchor,anchor_index=row
 r=dict(platform="Kickstarter",native_id=key,launch_utc=launch,canonical_url=url,title=title,author_pitch=pitch,category=cat,
        source_snapshot=source,source_data_record_1_based=index,source_day=day,anchor_snapshot=anchor,anchor_data_record_1_based=anchor_index,slice_index=i)
 if i in why:
  out.append({**r,"status":"excluded","verified_under":why[i]})
 else:
  open_rows.append({**r,"status":"unresolved","reason":"Offer unclear, mixed or possible gaming accessory."})
for name,rows in [("curated4",out),("curated4-held",open_rows)]:
 (root/(name+".ndjson")).write_text("".join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+"\n" for r in rows))
print(len(out),len(open_rows))
