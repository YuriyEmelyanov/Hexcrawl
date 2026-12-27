"""Generate dated, currently unresolved Kickstarter IDs with source records."""
from pathlib import Path
import csv,gzip,io,json,zipfile
from urllib.parse import unquote
parent=Path(__file__).parent
before=parent.parent/'hx1725'
def pending_ids(include_story=False):
 seen,done={},set()
 for f in before.glob('ks-*.tsv.gz'):
  year=int(f.name.rsplit('-',1)[1][:4])
  with gzip.open(f,'rt') as stream:
   for row in stream:
    ident,code,*extra=row.rstrip().split('\t'); ident=int(ident)
    if code.startswith('U'): seen[ident]=year
    else: done.add(ident)
 done.update(map(int,json.loads((before/'published-manual-ks.json').read_text())))
 done.update(r['native_id'] for r in json.loads((before/'kickstarter-cutoff.json').read_text())['exclude_from_all_sprint_counts'])
 for f in before.glob('story*-final.json'):
  done.update(r['native_id'] for r in json.loads(f.read_text()) if r['status'].startswith('W:'))
 if not include_story:
  with gzip.open(before/'story-resume-plan.json.gz','rt') as stream:
   done.update(x[0] for x in json.load(stream)['jobs'])
 return {key:yr for key,yr in seen.items() if key not in done}
def category(row):
 raw=(row.get('category_url') or '').split('/categories/',1)
 s=unquote(raw[1]) if len(raw)==2 else ((row.get('category_parent_name') or '')+'/'+(row.get('category_name') or '')).lstrip('/')
 return '/'.join(k.strip() for k in s.casefold().split('/'))
def source_rows(pending, source=None):
 visited=set()
 with zipfile.ZipFile(source or before/'ks-apr2026.zip') as archive:
  member,=[x for x in archive.namelist() if x.lower().endswith('.csv') and 'full campaigns' in x.lower()]
  with archive.open(member) as f:
   for i,r in enumerate(csv.DictReader(io.TextIOWrapper(f,encoding='utf-8-sig')),1):
    try: ident=int(r['id'])
    except (ValueError,TypeError): continue
    if ident not in pending or ident in visited:continue
    visited.add(ident)
    yield ident,pending[ident],i,category(r),r.get('name') or '',r.get('blurb') or '',r.get('project_url') or ''
if __name__=='__main__':
 import hashlib,heapq
 from collections import Counter,defaultdict
 stats=Counter()
 samples=defaultdict(list)
 for ident,year,i,c,t,b,u in source_rows(pending_ids()):
  top=c.split('/')[0]
  stats[top]+=1
  rank=int.from_bytes(hashlib.blake2b(str(ident).encode(),digest_size=8).digest(),'big')
  entry=(-rank,ident,t,b,c)
  if len(samples[top])<20:heapq.heappush(samples[top],entry)
  elif entry>samples[top][0]:heapq.heapreplace(samples[top],entry)
 (parent/'sample-pending.json').write_text(json.dumps({k:[e[1:] for e in sorted(v)] for k,v in samples.items()},ensure_ascii=False,indent=2))
 print(stats)
