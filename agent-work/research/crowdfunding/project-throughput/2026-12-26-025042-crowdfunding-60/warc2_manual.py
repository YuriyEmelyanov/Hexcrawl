"""Store the reviewed fixed-purpose campaigns from the original capture previews."""
import json
from pathlib import Path
from collections import Counter
root=Path(__file__).parent
verdicts={
 337680210:(8,"Funding the production of a police dramedy trailer"),
 334585282:(4,"Written fiction delivered as a signed paperback and e-book"),
 2070319006:(2,"DVD of the named film"),
 1864729219:(0,"Nonfiction book series on space, time, consciousness and reality"),
 447470481:(5,"Domestic hot water and energy monitoring device"),
 198395269:(0,"Automotive interface for users to work with their own cars"),
 368835290:(3,"Terracotta household heater and candle refills"),
 37910130:(0,"Record player that plays the lower side of the vinyl record"),
 980019524:(2,"Acoustic phone privacy accessory with cushions and charging cable"),
 1869605035:(2,"Additional display cases made for iPhone handsets"),
 1111762802:(3,"Solid wood acoustic guitar and case"),
 1836299172:(0,"Personal organizer and website"),
 695674875:(2,"Single-use elapsed-time clock"),
 1440043498:(1,"Mechanical metal ring that displays the calendar"),
 381741013:(0,"Hardware development shield displaying Arduino GPIO states"),
 1932824853:(2,"Compact folding hammock and carry bag"),
 1431882761:(1,"Home security camera, base station and mounts"),
 608798533:(2,"Variable typeface collection and printed type specimen"),
 1825725980:(8,"Signed edition of the author's fixed prose book, also read aloud"),
 1566522802:(4,"Dog footwear by size and colorway"),
 1653209052:(9,"Exhibiting recycled-material domestic goods including a custom luminaire"),
 1434962654:(1,"Commercial-flight privacy pillow and padded support frame"),
 1152230915:(5,"Signed hardcover prose mystery; paperbacks and audiobooks separately offered"),
}
out=[]
for fields in map(json.loads,(root/'warc2-preview.ndjson').open()):
 i,date,url,title,pitch,category,loc,queue,idx,digest,story,tiers=fields
 if i not in verdicts:continue
 n,reason=verdicts[i]
 evidence=story if n==0 else dict(tiers)[n]
 assert evidence
 out.append(dict(native_id=i,platform='Kickstarter',launch_utc=date,canonical_url=url,title=title,category=category,
     status='exclude_out_of_scope',reason=reason,evidence_excerpt=evidence[:175],
     evidence_locator='creator story' if n==0 else f'reward fragment {n}',
     capture=loc,capture_sha256=digest,plan=queue,plan_offset=idx))
with (root/'warc2-reviewed.ndjson').open('w') as f:
 for row in out:f.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
print(len(out),Counter(r['launch_utc'][:4] for r in out))
