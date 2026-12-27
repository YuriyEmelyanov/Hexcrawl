import gzip, hashlib, json, sys
from pathlib import Path
from collections import Counter

root=Path(__file__).parent
prefix=sys.argv[1]
summary_path=root/f'{prefix}-summary.json'
summary=json.loads(summary_path.read_text())
overrides=json.loads((root/'manual.json').read_text())
for y,s in summary.items():
    path=root/f'{prefix}-{y}.tsv.gz'
    with gzip.open(path,'rt') as f:
        rows=[l.rstrip('\n').split('\t') for l in f]
    count=Counter()
    for row in rows:
        number,code=row
        prev=overrides.get(number) if prefix=='ks-db' else None
        if prev:
            code=prev['verdict']
        if code=='D':
            code='U7'
        row[1]=code
        count[code]+=1
    with path.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
        for i,k in rows:
            writer.write(f'{i}\t{k}\n'.encode())
    orig={k:v for k,v in s.items() if not (k.startswith(('U','H:','E:','M:')) or k=='D')}
    unresolved=sum(v for k,v in count.items() if k.startswith('U'))
    historic=sum(v for k,v in count.items() if k.startswith('H:'))
    orig.update(count)
    orig.update(reviewed=len(rows)-unresolved, unresolved=unresolved,historical_carried=historic,
                new_reviewed=len(rows)-unresolved-historic,
                sha256_gzip=hashlib.sha256(path.read_bytes()).hexdigest())
    summary[y]=orig
summary_path.write_text(json.dumps(summary,ensure_ascii=False,indent=2))
