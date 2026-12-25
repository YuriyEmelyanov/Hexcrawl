"""Measure explicit author predicate phrases for manual rule selection."""
from pathlib import Path
import json,re,sqlite3
from collections import Counter
import pass22
from pass22 import guard, root, HOLD, MIX, sensitive, ambig, rpg, ambiguous_non_screen,risk
for n in ('eighteenth',):
 for line in (root/f'readback-{n}/refs.tsv').read_text().splitlines():
  ix,_,_,platform,*_=line.split('\t')
  if platform=='Kickstarter':
   for row in map(json.loads,(root/f'readback-{n}'/f'{ix}.ndjson').open()):
    guard.add(int(row[0] if isinstance(row,list) else row['native_id']))
if __name__=='__main__':
 d=sqlite3.connect(root/'stocked-residual.sqlite')
 phrases=Counter()
 for i,_,_,_,t,p,c in d.execute('select * from witness'):
  if i in guard:continue
  if any(x.search(t+' '+p) for x in (MIX,ambig,sensitive,rpg,HOLD,ambiguous_non_screen,risk)):continue
  for x in re.finditer(r"\b(?:is|are|make|build|create|design|develop|help fund|fund|introducing|developed|buy|produce|want)\s+(?:a|an|the|our|my)\s+([\w-]+(?:\s+[\w-]+){0,3})",p.casefold()):
   w=x[1].split()
   phrases.update(' '.join(w[:k]) for k in (2,3) if len(w)>=k)
 for x,n in phrases.most_common(110):
  print(n,x)
