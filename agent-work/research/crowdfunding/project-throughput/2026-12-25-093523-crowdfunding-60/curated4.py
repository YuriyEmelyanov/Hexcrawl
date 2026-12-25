"""Generate a stable manual review slice of the unresolved early Kickstarter portfolio."""
import json,re,sqlite3
from collections import defaultdict
from hashlib import sha256
from review_stock import root
from stocked_portfolio import prior_ids
guard=prior_ids()
for path in (*root.glob('purpose4-*.ndjson'), root/'curated-early-input.ndjson'):
    for row in map(json.loads,path.open()):
        guard.add(row[0])
for line in (root/'readback-third/refs.tsv').read_text().splitlines():
    ix,_,_,platform,_=line.split('\t')
    if platform=='Kickstarter':
        for row in map(json.loads,(root/'readback-third'/f'{ix}.ndjson').open()):
            guard.add(row[0] if isinstance(row,list) else row['native_id'])
groups={'fashion':[],'film & video':[],'design':[],'journalism':[]}
words=re.compile(r'(?i)\b(?:launch|create|build|open|produce|project|film|show|make|creating|bringing|fund|record|collect|support|made|help|develop|photography|stage|a\s+new|the\s+first)\b')
with sqlite3.connect(f"file:{root/'stocked-residual.sqlite'}?mode=ro",uri=True) as db:
    seen=set()
    for r in db.execute("select p.utc,p.url,p.anchor_source,p.anchor_row,w.* from project p join witness w on w.id=p.id where not p.protected and p.utc < '2019' order by p.id,w.source,w.source_row"):
        date,url,archive,ix,k,source,index,day,t,b,c=r
        cat=c.split('/')[0]
        if k in guard or k in seen or cat not in groups or not words.search(t+' '+b) or len(re.findall(r"[^\W\d_]+",b))<8:
            continue
        seen.add(k)
        groups[cat].append((sha256(str(k).encode()).hexdigest()[:14],[k,date,source,index,url,day,t,c,b,archive,ix]))
inputs=[]
for name,rows in groups.items():
    inputs.extend(row for _,row in sorted(rows)[:30])
(root/'curated4-input.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in inputs))
for i,r in enumerate(inputs):
    print(i,r[6],'|',' '.join(r[8].split())[:124])
