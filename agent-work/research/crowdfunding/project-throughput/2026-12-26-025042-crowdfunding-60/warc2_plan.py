"""Join residual Kickstarter IDs and canonical routes to saved creator-page captures."""
from pass83 import guard, root, norm
from warc_purpose import canon
from collections import defaultdict, Counter
import gzip,json,re,sqlite3
from pathlib import Path
for f in root.glob('readback-thirtyfifth/refs.tsv'):
 for record in f.read_text().splitlines():
  ix,_,_,platform,*_=record.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(f.parent/f'{ix}.ndjson').open()):
    guard.add(row[0])
published=set()
for f in root.glob('warc-*.ndjson'):
 for row in map(json.loads,f.open()):
  if isinstance(row,dict) and str(row.get('status','')).startswith('excluded'):published.add(row.get('native_id'))
sources=[('recent','recent-plan.gz'),('extra','extra-plan.gz')]
stories=defaultdict(list)
routes=defaultdict(set)
keys=defaultdict(set)
with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
 for i,date,url,src,index,protected,title,pitch,category in db.execute('select p.*, w.title, w.pitch, w.category from project p join witness w on p.id=w.id order by p.utc'):
  if norm(pitch) and len(norm(pitch).split())>4:keys[norm(pitch)].add(i)
  routes[canon(url)].add(i)
  if i not in guard and i not in published and not protected:
   stories[i].append((date,url,title,pitch,category))
aliases={i for ids in keys.values() if len(ids)>1 for i in ids}
opts={}
for label,name in sources:
 for pos,(i,y,route,capture) in enumerate(json.load(gzip.open(root/name,'rt'))['jobs']):
  if i in aliases or i not in stories or i in opts or capture['url'].find('/projects/')<0:continue
  args=max(stories[i],key=lambda t:len(t[3]))
  if canon(args[1])!=canon(capture['url']) or len(routes[canon(args[1])])!=1 or int(args[0][:4])!=y:continue
  if args[4].startswith('games') or re.search(r'\b(?:relaunch|re.launch|updated project)\b',args[2]+' '+args[3],re.I):continue
  opts[i]=[i,*args,capture,label,pos]
opts=sorted(opts.values(),key=lambda j:(j[1],j[0]))
print(len(opts),Counter(j[7] for j in opts),Counter(j[1][:4] for j in opts))
(root/'warc2-jobs.ndjson').write_text(''.join(json.dumps(j,ensure_ascii=False)+'\n' for j in opts))
