"""Apply extended positive exclusions to previously pending IDs only."""
from collections import Counter, defaultdict
from pathlib import Path
import gzip
import hashlib
import json
from review import berkeley, robots
from extended import evaluate
import sys

home=Path(__file__).parent
kind,prefix,*args=sys.argv[1:]
if kind=='db':
    source=berkeley(args[0]); first,last=2010,2018
    prior=defaultdict(set)
    for p in home.glob('ks-db-*.tsv.gz'):
        with gzip.open(p,'rt') as f:
            for row in f:
                i,v=row.strip().split('\t')
                prior[int(p.name.split('-')[2].split('.')[0])].add(int(i)) if v.startswith('U') else None
else:
    source=robots(args);first,last=2019,2026
    prior=None
seen=set()
data=defaultdict(dict)
checks=defaultdict(list)
life=defaultdict(Counter)
for i,y,t,b,c,u,s in source:
    if not first<=y<=last or (prior is not None and i not in prior[y]): continue
    r=life[y]
    r['source_rows']+=1
    if i in seen:
        r['duplicate_native_id']+=1
        continue
    seen.add(i)
    v=evaluate(t,b,c,u)
    if v:
        data[y][i]=v
        r[v]+=1
        rank=hashlib.sha256(str(i).encode()).hexdigest()[:10]
        checks[(y,v)].append((rank,i,t,b,c,u))
    else:
        r['pending']+=1
for y, rows in data.items():
    p=home/f'{prefix}-{y}.tsv.gz'
    with p.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
        for i,k in sorted(rows.items()):
            writer.write(f'{i}\t{k}\n'.encode())
    life[y]['new_reviewed']=len(rows)
    life[y]['sha256_gzip']=hashlib.sha256(p.read_bytes()).hexdigest()
summary={y:dict(s) for y,s in sorted(life.items())}
(home/f'{prefix}-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
(home/f'{prefix}-sample.json').write_text(json.dumps({f'{y}/{v}':sorted(vs)[:7] for (y,v),vs in checks.items()},ensure_ascii=False))
print({y:[v['source_rows'],v.get('new_reviewed',0),v.get('pending',0)] for y,v in summary.items()})
