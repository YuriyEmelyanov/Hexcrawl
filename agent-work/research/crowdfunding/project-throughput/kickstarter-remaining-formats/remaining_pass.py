"""Apply the high-specificity product-format supplement to still-pending rows."""
import csv,gzip,hashlib,io,json,sys,zipfile
from collections import Counter, defaultdict
from pathlib import Path
from more_products import classify_extra
from urllib.parse import unquote
here=Path(__file__).parent
material=Path(sys.argv[1])
pending={}
done=set()
for prefix in ('ks-db','ks-apr2026','ks-late','ks-more','ks-rewards'):
    for path in sorted(here.glob(prefix+'-*.tsv.gz')):
        y=int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as f:
            for l in f:
                i,v,*_=l.rstrip().split('\t');i=int(i)
                if v.startswith('U'):
                    pending[i]=y
                else:
                    done.add(i)
for i in done:
    pending.pop(i,None)
seen=set()
stats=defaultdict(Counter)
results=defaultdict(dict)
audit=defaultdict(list)
with zipfile.ZipFile(material) as z:
    names=[n for n in z.namelist() if n.lower().endswith('.csv') and 'full campaigns' in n.lower()]
    assert len(names)==1
    with z.open(names[0]) as source:
        for index,row in enumerate(csv.DictReader(io.TextIOWrapper(source,encoding='utf-8-sig')),1):
            try:i=int(row['id'])
            except (TypeError,ValueError):continue
            if i not in pending or i in seen:continue
            seen.add(i)
            y=pending[i]
            q=stats[y]
            q['source_pending_rows']+=1
            url=row.get('project_url')
            val=(row.get('category_url') or '').split('/categories/',1)
            c=unquote(val[1]) if len(val)==2 else ((row.get('category_parent_name') or '').strip()+'/'+(row.get('category_name') or '').strip()).lstrip('/')
            t,b=row.get('name'),row.get('blurb')
            v=classify_extra(t,b,c,url)
            if not v:
                q['still_pending']+=1
                continue
            q[v]+=1
            results[y][i]=v
            rank=hashlib.sha256(str(i).encode()).hexdigest()[:10]
            audit[v].append((rank,i,t,b,c,url))
for y, rows in sorted(results.items()):
    path=here/f'ks-format-{y}.tsv.gz'
    with path.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
        for i,v in sorted(rows.items()):
            writer.write(f'{i}\t{v}\n'.encode())
    stats[y]['new_reviewed']=len(rows)
    stats[y]['sha256_gzip']=hashlib.sha256(path.read_bytes()).hexdigest()
summary={str(y):dict(z) for y,z in sorted(stats.items())}
(here/'ks-format-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
(here/'ks-format-sample.json').write_text(json.dumps({v:sorted(a)[:25] for v,a in audit.items()},ensure_ascii=False))
print({y:[v['source_pending_rows'],v.get('new_reviewed',0)] for y,v in summary.items()})
