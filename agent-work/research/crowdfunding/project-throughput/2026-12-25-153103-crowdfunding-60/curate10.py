from remain8 import db,guard,root
import json,re
from collections import defaultdict
from hashlib import sha256
for name in ('stocked10-early','stocked10-later','evidence10'):
 for r in map(json.loads,(root/(name+'.ndjson')).open()):guard.add(r[0] if isinstance(r,list) else r['native_id'])
words=re.compile(r'(?i)\b(?:launch|create|build|open|produce|project|film|show|make|creating|bringing|fund|record|collect|support|made|help|develop|designed|a new|the first|our first)\b')
holds=re.compile(r'(?i)\b(?:game|role.?play|rpg|tabletop|worldbuilding|dungeon|sandbox|cartograph|fantasy|hex\w*|maps?|dice|miniature\w*)\b')
focus={'fashion':[],'food':[],'design':[],'film & video':[]}
seen=set()
for k,date,url,anchor,anchor_row,archive,ix,day,t,b,c in db.execute("select p.id,p.utc,p.url,p.anchor_source,p.anchor_row,w.source,w.source_row,w.day,w.title,w.pitch,w.category from project p join witness w on w.id=p.id where not p.protected and p.utc < '2019' order by p.id,w.source,w.source_row"):
 cat=c.split('/')[0]
 if cat not in focus or k in guard or k in seen or holds.search(t+' '+b) or not words.search(b) or len(b.split())<10:continue
 seen.add(k)
 focus[cat].append((sha256(('author-purpose-2010-2018:'+str(k)).encode()).hexdigest()[:14],[k,date,url,anchor,anchor_row,archive,ix,day,t,b,c]))
rows=[row for rs in focus.values() for _,row in sorted(rs)[:22]]
(root/'curate10-input.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
for n,r in enumerate(rows):print(n,re.sub(r'"+','"',r[8]),'|',re.sub(r'"+','"',r[9]))
