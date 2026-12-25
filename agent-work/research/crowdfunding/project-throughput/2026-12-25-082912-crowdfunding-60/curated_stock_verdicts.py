"""Reviewed labels for the stable 120-campaign early residual slice."""
import json
from review_stock import root
records=list(map(json.loads,(root/'curated-early-input.ndjson').open()))
manual={
 'specific food, drink, kitchen equipment or established restaurant': [0,1,2,3,4,5,6,7,8,9,10,11,13,14,15,17,20,21,22,24,25,26,27,28,29],
 'specific conservation, delivery or technical service': [12,16,19,47,73,80],
 'affiliated personal travel with no offered gaming product': [60,71],
 'named artwork, physical craft, toy or manufactured item': [30,32,33,34,36,37,38,40,41,43,45,46,48,50,51,52,53,54,55,56,57,58,59,64,68],
 'named photographic, documentary or conventional print work': [61,62,70,72,74,75,76,77,78,79,81,82,83,84,86,87,88,89],
 'named in-person performance, live recording or theatre facility': [90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,107,108,109,110,111,112,113,114,115,116,117,118,119],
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
for name,rows in [("curated-early",out),("curated-early-held",open_rows)]:
 (root/(name+".ndjson")).write_text("".join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+"\n" for r in rows))
print(len(out),len(open_rows))
