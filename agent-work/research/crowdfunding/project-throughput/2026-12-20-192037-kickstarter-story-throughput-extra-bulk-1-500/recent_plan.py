"""Plan matched exact original Kickstarter archives outside the saved early-story queue."""
import csv
import gzip
import io
import json
import re
import sys
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit,unquote
from pending import pending_ids,category
from extended import RG
from more_products import PROTECTED
from review import robots

root=Path(__file__).parent
before=root.parent/'hx1725'
def pathkey(u):
    m=re.match(r'^/projects/([^/]+)/([^/?#]+)',unquote(urlsplit(u or '').path).lower())
    return '/projects/'+'/'.join(m.groups()) if m else None

def obtain(manual_held=()):
    pending=pending_ids()
    for name in ('explicit-matches.json','item-matches.json','game-matches.json','media-matches.json','hex-all.json'):
        file=root/name
        if not file.exists():continue
        for row in json.loads(file.read_text()):
            pending.pop(row['id'] if isinstance(row,dict) else row[1],None)
    for i in manual_held:pending.pop(i,None)
    with gzip.open(before/'story-resume-plan.json.gz','rt') as stream:
        old=json.load(stream)
    for row in old['jobs']:pending.pop(row[0],None)
    return pending

def make_metadata(pending):
    routes=defaultdict(set)
    data={}
    def add(ident, ts, t, b, c, u, creator, source_row):
        route=pathkey(u)
        if not route or not t or ident in data:return
        if isinstance(ts,int) or re.fullmatch(r'\d{9,10}',str(ts or '')):
            dt=datetime.fromtimestamp(int(ts),timezone.utc)
        else:
            try:dt=datetime.fromisoformat((ts or '').replace(' UTC','+00:00').replace('Z','+00:00'))
            except ValueError:return
            if dt.tzinfo is None:dt=dt.replace(tzinfo=timezone.utc)
            else:dt=dt.astimezone(timezone.utc)
        if dt.year!=pending[ident] or not 2010<=dt.year<=2026 or dt>=datetime(2026,12,4,tzinfo=timezone.utc):
            return
        data[ident]=[ident,dt.year,t,b,c,u,int(dt.timestamp()),source_row]
        routes[route].add(ident)
        if str(creator).isdigit():
            routes['/projects/'+str(creator)+'/'+route.split('/')[-1]].add(ident)
    with zipfile.ZipFile(before/'ks-apr2026.zip') as archive:
        member,=[x for x in archive.namelist() if x.lower().endswith('.csv') and 'full campaigns' in x.lower()]
        with archive.open(member) as f:
            for index,row in enumerate(csv.DictReader(io.TextIOWrapper(f,encoding='utf-8-sig')),1):
                try:ident=int(row['id'])
                except (ValueError,TypeError):continue
                if ident not in pending:continue
                add(ident,row.get('launched_at'),row.get('name'),row.get('blurb') or '',category(row),row.get('project_url'),row.get('creator_id'),['pin April 2026 full campaign CSV',index])
    for file in sorted(before.glob('web-*.json.gz')):
        with gzip.open(file,'rt') as stream:
            for line,content in enumerate(stream,1):
                obj=json.loads(content)
                obj=obj.get('data',obj)
                for q in obj.get('projects',[obj]):
                    try: ident,ts=int(q['id']),int(q['launched_at'])
                    except (ValueError,TypeError,KeyError):continue
                    if ident not in pending or ident in data:continue
                    user=q.get('creator') or {}
                    cat=q.get('category') or {}
                    if not isinstance(cat,dict):continue
                    add(ident,ts,q.get('name'),q.get('blurb') or '',cat.get('slug') or '',(q.get('urls') or {}).get('web',{}).get('project'),user.get('id'),[file.name,line])
    return routes,data

def main():
    mode = 'extra' if '--extra' in sys.argv[1:] else 'recent'
    pending=obtain()
    if mode=='extra':
        with gzip.open(root/'recent-plan.json.gz','rt') as source:
            for job in json.load(source)['jobs']:pending.pop(job[0],None)
        for name in ('catalog-matches.json','reward-purpose-matches.json'):
            f=root/name
            if f.exists():
                for row in json.loads(f.read_text()):pending.pop(row[1],None)
    routes, data=make_metadata(pending)
    pools={}
    docs={}
    for path in sorted((root/('cc-extra' if mode=='extra' else 'cc')).glob('CC-MAIN-*.json.gz')):
        d=json.loads(gzip.decompress(path.read_bytes()))
        if d.get('error'):
            docs[path.name]={'error':d['error']}
            continue
        hits=0
        for q in d.get('capture_urls',()):
            if q.get('status')!='200' or q.get('mime-detected',q.get('mime')) not in ('text/html','application/xhtml+xml'):continue
            route=pathkey(q['url'])
            ids=routes.get(route)
            if not ids or len(ids)!=1:continue
            i=next(iter(ids)); b=data[i]; n=int(q['length'])
            if n<3000 or n>524288 or not q.get('filename') or int(q['timestamp'][:4])<b[1]:continue
            hits+=1
            url=q['url'].split('?')[0]
            rank=(abs(int(q['timestamp'][:4])-b[1]),not url.endswith('/description'), q['timestamp'])
            if i not in pools or rank<pools[i][0]:pools[i]=(rank,q,route)
        docs[path.name]={'urls':d['captures'],'candidate_capture_matches':hits,'index_file_sha256':sha256(path.read_bytes()).hexdigest()}
    def key(i):
        _,y,t,b,c,u,ts,loc=data[i]
        sensitive=RG.search((t or '')+' '+(b or '')) or PROTECTED.search((t or '')+' '+(b or ''))
        return bool(sensitive), c.split('/')[0]=='games',sha256(str(i).encode()).hexdigest()[:12]
    planned=[]
    facts={}
    for ident in sorted(pools,key=key):
        _,q,route=pools[ident]
        planned.append([ident,data[ident][1],route,{k:q[k] for k in ('url','timestamp','filename','offset','length')}])
        facts[ident]=data[ident]
    with gzip.open(root/f'{mode}-plan.json.gz','wt') as stream:
        json.dump({'index_sources':docs,'matched':len(planned),'jobs':planned},stream,separators=(',',':'),ensure_ascii=False)
    with gzip.open(root/f'{mode}-meta.json.gz','wt') as stream:
        json.dump(facts,stream,separators=(',',':'),ensure_ascii=False)
    print(json.dumps({'pending_requested':len(pending),'strong_dated_route_joins':len(data),'scheduled_captures':len(planned),'sources':docs},ensure_ascii=False))
if __name__=='__main__':main()
