"""Screen full campaign CSV by native ID and UTC launch, using both saved evidence rules."""
import csv
import gzip
import hashlib
import io
import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import re
import sys
import zipfile
from urllib.parse import unquote

from extended import evaluate
from review import classify, route, TO_STRONG, CONTEXT

root=Path(__file__).parent
material=Path(sys.argv[1])
prefix=sys.argv[2]
allowed={'successful','failed','canceled','cancelled','suspended','live','purged'}
history=json.loads((root/'historic.json').read_text())
known=set()
base_y={}
for glob in ('ks-db-*.tsv.gz','ks-more-*.tsv.gz'):
    for path in sorted(root.glob(glob)):
        yr=int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as f:
            for l in f:
                i,v=l.rstrip('\n').split('\t')
                i=int(i)
                base_y[i]=yr
                if not v.startswith('U'):
                    known.add(i)
dated_conflicts=[]
problems=Counter()
data={}
outcomes=defaultdict(Counter)
stats=defaultdict(Counter)
by_year=defaultdict(dict)
candidate=defaultdict(list)
previous={}
def dto(s):
    if not s:return None
    s=s.strip()
    if re.fullmatch(r'\d{9,10}',s):
        return datetime.fromtimestamp(int(s),timezone.utc)
    d=datetime.fromisoformat(s.replace(' UTC','+00:00').replace('Z','+00:00'))
    return d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d.astimezone(timezone.utc)

def category(r):
    text=(r.get('category_url') or '').split('/categories/',1)
    if len(text)==2: return unquote(text[1]).lower()
    p=(r.get('category_parent_name') or '').lower()
    q=(r.get('category_name') or '').lower()
    return p+'/'+q if p else q
with zipfile.ZipFile(material) as z:
    files=[n for n in z.namelist() if n.lower().endswith('.csv') and 'full campaigns' in n.lower()]
    assert len(files)==1
    with z.open(files[0]) as raw:
        for index,row in enumerate(csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')),1):
            ps=(row.get('state') or '').lower()
            problems['csv_rows']+=1
            if ps not in allowed:
                problems['state_not_established_launch:'+ps]+=1
                continue
            try:
                ident=int(row['id'])
                date=dto(row['launched_at'])
                if date is None:
                    problems['missing_launch_in_public_states']+=1
                    continue
                year=date.year
            except (TypeError, ValueError,KeyError):
                problems['bad_id_or_start']+=1
                continue
            if not 2010<=year<=2026:
                problems['outside_year_scope:'+str(year)]+=1
                continue
            if date>datetime(2026,12,20,17,25,7,tzinfo=timezone.utc):
                problems['later_than_launch_of_research']+=1
                continue
            t,b,u=row.get('name'),row.get('blurb'),row.get('project_url')
            outcomes[year][ps]+=1
            st=stats[year]
            st['date_valid_rows']+=1
            if ident in data:
                st['duplicate_row_by_id']+=1
                if data[ident]!=year:
                    dated_conflicts.append([ident,data[ident],year,'duplicate within Kaggle'])
                continue
            data[ident]=year
            if ident in base_y and year!=base_y[ident]:
                st['date_year_conflict_with_berkeley']+=1
                dated_conflicts.append([ident,base_y[ident],year,'Berkeley vs Kaggle'])
                continue
            if ident in known:
                st['already_reviewed']+=1
                continue
            st['new_native_id_to_primary_archives']+=ident not in base_y
            st['overlap_previously_pending']+=ident in base_y
            h=history.get(route(u)) if u else None
            if h and h.get('year')==year:
                verdict=h['verdict']
            else:
                h=None
                verdict=classify((ident,year,t,b,category(row),u,ps),{})
                if verdict.startswith('U') or verdict=='D':
                    verdict=evaluate(t,b,category(row),u) or ('U7' if verdict=='D' else verdict)
            by_year[year][ident]=verdict
            st[verdict]+=1
            if verdict=='U3' or h:
                candidate[year].append({'id':ident,'title':t,'blurb':b,'url':u,'state':ps,'verdict':verdict,'launch_utc':date.isoformat(),'backers':row.get('backers_count'),'pledged':row.get('pledged'),'currency':row.get('currency'),'historic':h})
            if index%150000==0:print('at CSV row',index,flush=True)
for y, rows in sorted(by_year.items()):
    path=root/f'{prefix}-{y}.tsv.gz'
    with path.open('wb') as out,gzip.GzipFile(fileobj=out,filename='',mode='wb',mtime=0) as writer:
        for i,v in sorted(rows.items()):
            writer.write(f'{i}\t{v}\n'.encode())
    st=stats[y]
    st['ledger_rows']=len(rows)
    st['reviewed']=sum(1 for v in rows.values() if not v.startswith('U'))
    st['historical_carried']=sum(1 for v in rows.values() if v.startswith('H:'))
    st['new_reviewed']=st['reviewed']-st['historical_carried']
    st['unresolved']=len(rows)-st['reviewed']
    st['sha256_gzip']=hashlib.sha256(path.read_bytes()).hexdigest()
summary={str(y):dict(st) for y,st in sorted(stats.items())}
(root/f'{prefix}-summary.json').write_text(json.dumps({'years':summary,'discarded_records':dict(problems),'state_counts':{str(y):dict(c) for y,c in outcomes.items()},'date_year_conflicts':dated_conflicts},ensure_ascii=False,indent=2))
(root/f'{prefix}-candidates.json').write_text(json.dumps(candidate,ensure_ascii=False))
print({y:[v['date_valid_rows'],v.get('new_reviewed',0),v.get('historical_carried',0),v.get('unresolved',0)] for y,v in summary.items()})
print(problems)
