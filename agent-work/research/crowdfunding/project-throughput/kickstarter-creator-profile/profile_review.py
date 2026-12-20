"""Review only pending Kickstarter IDs using distinct original profile descriptions."""
import csv,gzip,hashlib,io,json,re,sys,zipfile
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import unquote
from review import tidy, classify
from extended import RG, evaluate
from more_products import PROTECTED, classify_extra

home=Path(__file__).parent
pending={}
done=set(json.loads(Path(sys.argv[2]).read_text()))
for kind in ('ks-db','ks-apr2026','ks-late','ks-more','ks-rewards','ks-format'):
    for path in home.glob(kind+'-*.tsv.gz'):
        y=int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as f:
            for l in f:
                i,v,*_=l.rstrip().split('\t');i=int(i)
                if v.startswith('U'):pending[i]=y
                else:done.add(i)
for i in done:
    pending.pop(i,None)
seen=set()
audit=defaultdict(list)
records=defaultdict(dict)
proof=defaultdict(Counter)
tokens=lambda text:set(re.findall(r"[^\W\d_]{3,}",text.lower()))
with zipfile.ZipFile(sys.argv[1]) as z:
    names=[n for n in z.namelist() if n.lower().endswith('.csv') and 'full campaigns' in n.lower()]
    assert len(names)==1
    with z.open(names[0]) as src:
        for index,r in enumerate(csv.DictReader(io.TextIOWrapper(src,encoding='utf-8-sig')),1):
            try:i=int(r['id'])
            except (TypeError,ValueError):continue
            if i not in pending or i in seen:continue
            seen.add(i)
            y=pending[i]
            q=proof[y];q['pending_native_ids_with_april_record']+=1
            base, extra, name, profile_name=[tidy(r.get(k)) for k in ('blurb','profile_blurb','name','profile_name')]
            if len(extra)<28:
                continue
            q['has_profile_text']+=1
            if len(tokens(extra)-tokens(base))<3:
                continue
            q['meaningfully_different_profile_text']+=1
            if not name or not profile_name:
                q['no_paired_titles']+=1
                continue
            a,b=tokens(name),tokens(profile_name)
            if not a or not b or len(a&b)<max(1,round(min(len(a),len(b))*.65)) or min(len(a&b)/len(a),len(a&b)/len(b))<.4:
                q['title_mismatch']+=1
                continue
            q['campaign_profile_reconciled']+=1
            txt=name+' '+base+' '+profile_name+' '+extra
            if RG.search(txt) or PROTECTED.search(txt):
                q['protected_rpg_or_hex_indicators']+=1
                continue
            v=(r.get('category_url') or '').split('/categories/',1)
            c=unquote(v[1]) if len(v)==2 else ((r.get('category_parent_name') or '').strip()+'/'+(r.get('category_name') or '').strip()).lstrip('/')
            route=r.get('project_url')
            proof_one=evaluate(name,base+' '+extra,c,route) or classify_extra(profile_name,extra,c,route)
            if not proof_one:
                narrow=classify((i,y,profile_name,extra,c,route,r.get('state')), {})
                proof_one=narrow if narrow.startswith('E:') else None
            if not proof_one:
                continue
            v='P:'+proof_one
            records[y][i]=v
            q[v]+=1
            rank=hashlib.sha256(str(i).encode()).hexdigest()[:10]
            audit[v].append((rank,i,name,base,profile_name,extra,c,route))
for y,s in sorted(proof.items()):
    d=records[y]
    if not d:continue
    dest=home/f'ks-profile-{y}.tsv.gz'
    with dest.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
        for i,k in sorted(d.items()):
            writer.write(f'{i}\t{k}\n'.encode())
    s['new_reviewed']=len(d)
    s['sha256_gzip']=hashlib.sha256(dest.read_bytes()).hexdigest()
summary={str(y):dict(z) for y,z in sorted(proof.items())}
(home/'ks-profile-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
(home/'ks-profile-sample.json').write_text(json.dumps({v:sorted(a)[:16] for v,a in audit.items()},ensure_ascii=False))
print({y:[v['pending_native_ids_with_april_record'],v.get('meaningfully_different_profile_text',0),v.get('campaign_profile_reconciled',0),v.get('new_reviewed',0)] for y,v in summary.items()})
