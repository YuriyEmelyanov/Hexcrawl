"""Read already indexed original Kickstarter story captures for still unresolved IDs."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor,as_completed
from datetime import datetime,timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit,unquote
from urllib.request import urlopen,Request
from lxml import html
import gzip,json,os,re,sqlite3,sys

from extended import RG,evaluate
from more_products import PROTECTED,classify_extra
from review import tidy,classify

home=Path(__file__).parent
pending={}
resolved=set(json.loads(Path(sys.argv[2]).read_text()))
for spec in ('ks-db','ks-apr2026','ks-late','ks-more','ks-rewards','ks-format','ks-profile','ks-updates','ks-language'):
    for path in home.glob(spec+'-*.tsv.gz'):
        y=int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as f:
            for l in f:
                i,v,*_=l.rstrip().split('\t');i=int(i)
                if v.startswith('U'):pending[i]=y
                else:resolved.add(i)
for i in resolved:pending.pop(i,None)
def pathkey(u):
    m=re.match(r'^/projects/([^/]+)/([^/?#]+)',unquote(urlsplit(u).path).lower())
    return '/projects/'+'/'.join(m.groups()) if m else None
db=sqlite3.connect('file:hx1430/rep/public-kickstarter.db?mode=ro&immutable=1',uri=True)
cats=dict(db.execute('select id,slug from category'))
routes={}
primary={}
for i,ts,title,blurb,c,u,creator,slug in db.execute('select id,launched_at,name,blurb,category_id,url_project,creator_id,slug from project'):
    if i not in pending or not ts or not u or not slug or not title:continue
    y=datetime.fromtimestamp(ts,timezone.utc).year
    if y!=pending[i]:continue
    base=(i,y,title,blurb,cats.get(c,''),u,ts)
    primary[i]=base
    if (r:=pathkey(u)):routes.setdefault(r,set()).add(i)
    routes.setdefault('/projects/'+str(creator)+'/'+slug.lower(),set()).add(i)
db.close()
pools={}
valid_files=[]
saved_plan_path = os.environ.get('HX_ARCHIVE_SAVED_PLAN')
if saved_plan_path:
    with gzip.open(saved_plan_path, 'rt') as source:
        saved_plan = json.load(source)
    valid_files = saved_plan['index_sources']
    for ident, launch_year, route, locator in saved_plan['jobs']:
        if ident not in primary or primary[ident][1] != launch_year:
            continue
        if routes.get(route) == {ident}:
            pools[ident] = (None, locator, route)
else:
    for p in sorted(Path('hx1615/cc').glob('CC-MAIN-*.json.gz')):
        d=json.loads(gzip.decompress(p.read_bytes()))
        if d.get('error'):continue
        valid_files.append(p.name)
        for q in d.get('capture_urls',[]):
            if q.get('status')!='200' or q.get('mime-detected',q.get('mime')) not in ('text/html','application/xhtml+xml'):continue
            route=pathkey(q['url'])
            ids=routes.get(route)
            if not ids or len(ids)!=1:continue
            i=next(iter(ids)); b=primary[i]; n=int(q['length'])
            if n<2000 or n>240000 or not q.get('filename') or int(q['timestamp'][:4])<b[1]:continue
            rank=(abs(int(q['timestamp'][:4])-b[1]),not q['url'].split('?')[0].endswith('/description'), q['timestamp'])
            old=pools.get(i)
            if not old or rank<old[0]:pools[i]=(rank,q,route)
def key(i):
    _,y,t,b,c,u,ts=primary[i]
    protected=RG.search((t or '')+' '+(b or '')) or PROTECTED.search((t or '')+' '+(b or ''))
    direct=c.split('/')[0] in {'technology','publishing','film & video','comics','art','design','music','food','fashion','crafts','journalism','dance','theater','photography'}
    return bool(protected), not direct, sha256(str(i).encode()).hexdigest()[:12]
prior_attempts = set()
if len(sys.argv) > 4:
    for source in sys.argv[4:]:
        with open(source) as previous:
            prior_attempts.update(json.loads(line)['native_id'] for line in previous if line.strip())
jobs = [i for i in sorted(pools,key=key) if i not in prior_attempts][:int(sys.argv[1])]
prefix = sys.argv[3] if len(sys.argv)>3 else 'story' 
plan={'index_sources':valid_files,'matched_pending_ids_with_direct_or_native_creator_alias':len(pools),'selected_jobs':len(jobs),'jobs':[(i,primary[i][1],pools[i][2],{k:pools[i][1][k] for k in ('url','timestamp','filename','offset','length')}) for i in jobs]}
(home/f'{prefix}-plan.json').write_text(json.dumps(plan,ensure_ascii=False))
print('selection',len(pools),len(jobs),flush=True)
if os.environ.get('HX_ARCHIVE_PLAN_ONLY') == '1':
    sys.exit(0)

def one(i):
    i,y,t,b,c,u,launch=primary[i]
    _,q,route=pools[i]
    f,st,ln=q['filename'],int(q['offset']),int(q['length'])
    loc={k:q[k] for k in ('url','timestamp','filename','offset','length')}
    row={'native_id':i,'launch_year':y,'year_anchor_epoch':launch,'route':route,'capture':loc}
    try:
        req=Request('https://data.commoncrawl.org/'+f,headers={'Range':f'bytes={st}-{st+ln-1}','Accept-Encoding':'identity'})
        with urlopen(req,timeout=12) as res:
            raw=res.read(ln+1)
            if res.status!=206 or len(raw)!=ln or not res.headers.get('Content-Range','').startswith(f'bytes {st}-{st+ln-1}/'):
                raise ValueError(f'payload range size mismatch {res.status} {len(raw)}')
        dec=gzip.decompress(raw)
        row['warc_sha256']=sha256(dec).hexdigest()
        body=dec.split(b'\r\n\r\n',2)[-1]
        if body.startswith(b'\x1f\x8b'):body=gzip.decompress(body)
        page=html.fromstring(body)
        canonical=page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
        expected={route,pathkey(u)}
        archive_path=pathkey(canonical)
        title=tidy(page.xpath('string(//meta[@property="og:title"]/@content)') or page.xpath('string(//title)'))
        if archive_path not in expected:
            row.update(status='U:unconfirmed_canonical_route')
            return row
        if not title or ('kickstarter' in title.lower() and len(title)<16):
            row.update(status='U:generic_document')
            return row
        nodes=page.xpath('//*[@id="story" or @id="project-description"]|//*[contains(concat(" ", normalize-space(@class), " "), " full-description ") or contains(concat(" ", normalize-space(@class), " "), " project-description ")]')
        if not nodes:
            row.update(status='U:story_container_unavailable')
            return row
        text=tidy(' '.join(t.strip() for t in nodes[0].xpath('.//text()[not(ancestor::style) and not(ancestor::script)]')))[:45000]
        row.update(archive_canonical=archive_path,story_chars=len(text))
        if len(text)<180:
            row.update(status='U:short_story')
            return row
        if RG.search(t+' '+(b or '')+' '+text) or PROTECTED.search(t+' '+(b or '')+' '+text):
            row.update(status='U:possible_game_or_mixed_scope')
            return row
        evidence_text=(b or '')+' '+text
        v=evaluate(t,evidence_text,c,u) or classify_extra(t,evidence_text,c,u)
        if not v:
            test=classify((i,y,t,evidence_text,c,u,'archived'),{})
            v=test if test.startswith('E:') else None
        row.update(status='W:'+v if v else 'U:insufficient_affirmative_campaign_type',
                   locator='creator story root, matching project canonical URL and native ID crosswalk',
                   year_anchor='pinned Berkeley SQLite project.launch_at and original campaign URL')
    except Exception as e:
        row.update(status='U:source_request_failed',observed_error=str(e))
    return row

out=home/f'{prefix}-results.jsonl'
with ThreadPoolExecutor(max_workers=12) as pool, out.open('w') as w:
    tasks=[pool.submit(one,i) for i in jobs]
    count=Counter()
    for x in as_completed(tasks):
        a=x.result(); w.write(json.dumps(a,ensure_ascii=False,separators=(',',':'))+'\n');w.flush()
        count[a['status']]+=1
        if sum(count.values())%50==0:print(sum(count.values()),dict(count),flush=True)
print('COMPLETE',dict(count),flush=True)
