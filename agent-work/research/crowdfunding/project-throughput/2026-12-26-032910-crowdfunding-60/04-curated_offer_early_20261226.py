"""Draw a deterministic early Kickstarter sample to check specific creator offers directly."""
from pass102 import guard, norm, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen,risk
import json,re,sqlite3
from collections import defaultdict
from hashlib import sha256
for part in ('early','later'):
 p=root/f'pass102-{part}.ndjson'
 if p.is_file():guard.update(json.loads(l)[0] for l in p.open())
groups=defaultdict(list)
records={}
held=set()
with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
 for i,date,url,anchor,anchor_row,protected,src,row,day,title,pitch,category in db.execute('select p.*,w.source,w.source_row,w.day,w.title,w.pitch,w.category from project p join witness w on p.id=w.id order by p.id,length(w.pitch) desc,w.source'):
  if i in guard or protected or date[:4]>'2018':continue
  text=title+' '+pitch
  if any(x.search(text) for x in (MIX,ambig,sensitive,rpg,HOLD,ambiguous_non_screen,risk)):
   held.add(i);continue
  if re.search(r'\b(?:relaunch\w*|re.launch\w*|second attempt|first attempt|dungeons?|online games?|board games?|bonus rules|dice|handbook for DMs|choose your own|players?|characters?|role.play|storytelling platform|illustration assets?|mapping software|map editor|locations? on a grid)\b',text,re.I):
   held.add(i);continue
  if i in records or not title or norm(title)==norm(pitch) or len(norm(pitch).split())<15 or category.startswith('games'):continue
  records[i]=[i,date,src,row,url,day,title,category,pitch,anchor,anchor_row]
 sigs=defaultdict(set)
 for i,p,t in db.execute('select id,pitch,title from witness'):
  sigs[('pitch',norm(p))].add(i)
  sigs[('title',norm(re.sub(r'\s*\((?:canceled|cancelled|suspended)\)\s*$','',t,flags=re.I)))].add(i)
 for i,row in records.items():
  if i in held or len(sigs['pitch',norm(row[8])])>1 or len(sigs['title',norm(re.sub(r'\s*\((?:canceled|cancelled|suspended)\)\s*$','',row[6],flags=re.I))])>1:continue
  group=row[7].split('/')[0]
  groups[group].append((sha256((str(i)+':early-specific-20261226').encode()).hexdigest(),row))
selected=[row for group in sorted(groups) for _,row in sorted(groups[group])[40:56]]
with (root/'curated-offer-early-input.ndjson').open('w') as f:
 for row in selected:f.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
print({g:len(v) for g,v in groups.items()},len(selected))
