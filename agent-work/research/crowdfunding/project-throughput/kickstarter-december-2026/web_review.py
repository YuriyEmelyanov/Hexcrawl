"""Review new or pending projects from exact Web Robots archive captures."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import gzip, hashlib, json, sys
from review import classify, route, TO_STRONG, CONTEXT
from extended import evaluate

directory=Path(__file__).parent
hist=json.loads((directory/'historic.json').read_text())
resolved=set()
known_year={}
for glob in ('ks-db-*.tsv.gz','ks-more-*.tsv.gz','ks-apr2026-*.tsv.gz','ks-rewards-*.tsv.gz'):
    for path in directory.glob(glob):
        cod=int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as f:
            for line in f:
                i,v,*_=line.rstrip().split('\t');i=int(i)
                known_year[i]=cod
                if not v.startswith('U'):resolved.add(i)

seen={}
sources={}
issues=Counter()
records=defaultdict(dict)
stats=defaultdict(Counter)
candidates=[]
allowed={'successful','failed','canceled','cancelled','suspended','live','purged'}
for arg in sys.argv[1:]:
    path=Path(arg)
    counts=Counter()
    sources[path.name]=counts
    with gzip.open(path,'rt') as f:
        for line in f:
            if not line.strip():continue
            rec=json.loads(line)
            rec=rec.get('data',rec)
            for x in rec.get('projects',[rec]):
                counts['raw_rows']+=1
                try:
                    i=int(x['id'])
                    date=datetime.fromtimestamp(int(x['launched_at']),timezone.utc)
                    y=date.year
                except (TypeError,KeyError,ValueError,OverflowError):
                    counts['missing_id_or_utc_start']+=1
                    continue
                if y<2010 or y>2026 or date>datetime(2026,12,20,17,25,7,tzinfo=timezone.utc):
                    counts['out_of_scope_date']+=1
                    continue
                state=str(x.get('state','')).lower()
                if state not in allowed:
                    counts['state_without_verified_launch']+=1
                    continue
                if i in seen:
                    counts['previous_snapshot_seen_id']+=1
                    if seen[i]!=y:counts['launch_year_conflict']+=1
                    continue
                seen[i]=y
                if i in known_year and known_year[i]!=y:
                    counts['launch_year_conflict']+=1
                    continue
                if i in resolved:
                    counts['already_reviewed']+=1
                    continue
                st=stats[y]
                st['available_unique_after_dedup']+=1
                st['not_in_earlier_source_ledgers']+=i not in known_year
                c=x.get('category') or ''
                if isinstance(c,dict):c=c.get('slug') or ''
                u=((x.get('urls') or {}).get('web') or {}).get('project')
                t,b=x.get('name'),x.get('blurb')
                h=hist.get(route(u)) if u else None
                if h and h.get('year')==y:
                    v=h['verdict']
                else:
                    h=None
                    v=classify((i,y,t,b,c,u,state),{})
                    if v.startswith('U') or v=='D':v=evaluate(t,b,c,u) or ('U7' if v=='D' else v)
                records[y][i]=v
                st[v]+=1
                counts['accepted_for_screen']+=1
                counts['reviewed_from_this_snapshot']+=not v.startswith('U')
                if v=='U3' or h:
                    candidates.append({'id':i,'year':y,'name':t,'blurb':b,'url':u,'state':state,'start_utc':date.isoformat(),'v':v,'historic':h,'snapshot':path.name})
result={}
for y,st in sorted(stats.items()):
    path=directory/f'ks-late-{y}.tsv.gz'
    with path.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
        for i,v in sorted(records[y].items()):
            writer.write(f'{i}\t{v}\n'.encode())
    data=list(records[y].values())
    total=sum(not v.startswith('U') for v in data)
    historical=sum(v.startswith('H:') for v in data)
    result[y]=dict(st)|{'ledger_rows':len(data),'reviewed':total,'historical_carried':historical,'new_reviewed':total-historical,
                         'unresolved':len(data)-total,'sha256_gzip':hashlib.sha256(path.read_bytes()).hexdigest()}
(directory/'ks-late-summary.json').write_text(json.dumps({'years':result,'sources':sources},ensure_ascii=False,indent=2))
(directory/'ks-late-candidates.json').write_text(json.dumps(candidates,ensure_ascii=False))
print({y:[v['available_unique_after_dedup'],v['not_in_earlier_source_ledgers'],v['new_reviewed'],v['historical_carried']] for y,v in result.items()})
