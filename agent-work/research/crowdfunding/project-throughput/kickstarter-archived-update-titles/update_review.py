"""Use archived public campaign update titles as additional corroboration."""
import gzip,hashlib,json,re,sqlite3,sys
from collections import Counter,defaultdict
from datetime import datetime,timezone
from pathlib import Path
from extended import RG, evaluate
from more_products import PROTECTED, classify_extra
from review import tidy

root=Path(__file__).parent
pending={}
resolved=set(json.loads(Path(sys.argv[2]).read_text()))
for prefix in ('ks-db','ks-apr2026','ks-late','ks-more','ks-rewards','ks-format','ks-profile'):
    for path in root.glob(prefix+'-*.tsv.gz'):
        y=int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as f:
            for l in f:
                i,v,*_=l.rstrip().split('\t');i=int(i)
                if v.startswith('U'):pending[i]=y
                else:resolved.add(i)
for i in resolved:pending.pop(i,None)
generic=re.compile(r'(?i)^(?:project\s+(?:launched|ended|failed|canceled|active|live|funded)|story update|stretch goal\w*|shipping update|update\s+\d+|thank(s| you)[!. ]*|(?:day|week|month)\s+\d+|we did it[!. ]*)$')
matchers=re.compile(r'(?i)\b(?:film|album|music|screening|recorded|vinyl|CDs?|comics?|novel|book|documentary|recording|art\s+print|enamel|production|factory|teaser|pre-order|publishing|trailer|festival|cast(?:ing)?|edition|cover)\b')
reject=re.compile(r'(?i)\b(?:game\s+add[\s-]*on|bonus\s+(?:RPG|adventure\s+map)|miniatures?|dice|encounter\w*|map\w*|table[\s-]*top|role[\s-]*play\w*|regional\s+tool|game\s+master|sandbox)\b')
source=Path(sys.argv[1])
by=defaultdict(Counter)
out=defaultdict(dict)
audit=defaultdict(list)
ctx=defaultdict(list)
with sqlite3.connect(f'file:{source}?mode=ro&immutable=1',uri=True) as db:
    for i,ts,n,tx in db.execute('select project_id,post_unix_timestamp,update_number,title from "update"'):
        if i not in pending:continue
        w=tidy(tx)
        if len(w)>=15 and not generic.fullmatch(w):
            ctx[i].append((ts,n,w))
    cats=dict(db.execute('select id,slug from category'))
    for i,ts,t,b,c,u,s in db.execute('select id,launched_at,name,blurb,category_id,url_project,state from project'):
        if i not in pending or not ts:continue
        y=datetime.fromtimestamp(ts,timezone.utc).year
        if not 2010<=y<=2018 or pending[i]!=y:continue
        q=by[y];q['unresolved_in_berkeley']+=1
        data=ctx.get(i,[])
        if not data:continue
        q['with_specific_update_title']+=1
        cat=cats.get(c,'') or ''
        txt0=tidy(t)+' '+tidy(b)
        if any(f.search(txt0) for f in (RG,PROTECTED,reject)) or any(any(f.search(r[2]) for f in (RG,PROTECTED,reject)) for r in data):
            q['held_for_game_or_map_signal']+=1
            continue
        if not b or len(tidy(b))<22:continue
        prior=evaluate(t,b,cat,u) or classify_extra(t,b,cat,u)
        if prior:continue
        for stamp,n,w in data:
            if not matchers.search(w):continue
            if re.search(r'(?i)\b(?:launches|new kickstarter|other project)\b',w):continue
            val=evaluate(t,tidy(b)+' '+w,cat,u) or classify_extra(t,tidy(b)+' '+w,cat,u)
            if val and val not in {'X:specific-device','X:physical-design','L:physical-design'}:
                code='T:'+val
                out[y][i]=(code,stamp,n)
                q[code]+=1
                rank=hashlib.sha256(str(i).encode()).hexdigest()[:10]
                audit[code].append((rank,i,t,b,cat,u,stamp,n,w))
                break
for y,d in sorted(out.items()):
    dest=root/f'ks-updates-{y}.tsv.gz'
    with dest.open('wb') as op,gzip.GzipFile(fileobj=op,filename='',mode='wb',mtime=0) as writer:
        for i,k in sorted(d.items()):
            writer.write('\t'.join(map(str,(i,*k))).encode()+b'\n')
    by[y]['new_reviewed']=len(d)
    by[y]['sha256_gzip']=hashlib.sha256(dest.read_bytes()).hexdigest()
summary={str(y):dict(z) for y,z in sorted(by.items())}
(root/'ks-updates-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
(root/'ks-updates-sample.json').write_text(json.dumps({v:sorted(a)[:14] for v,a in audit.items()},ensure_ascii=False))
print({y:[v['unresolved_in_berkeley'],v.get('with_specific_update_title',0),v.get('new_reviewed',0)] for y,v in summary.items()})
