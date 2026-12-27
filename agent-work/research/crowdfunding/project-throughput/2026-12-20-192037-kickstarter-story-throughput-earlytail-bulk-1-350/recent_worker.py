"""Review archived native creator stories using an exact dated project-to-capture join."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor,as_completed
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit,unquote
import httpx
from urllib.request import getproxies
from lxml import html
import gzip,json,os,re,sys
from review import tidy,classify
from extended import RG,evaluate
from more_products import PROTECTED,classify_extra
from explicit_media import screen as any_media
from explicit import screen as explicit_deliverable
from game_formats import screen as clear_game
from recent_plan import pathkey
http = httpx.Client(proxy=getproxies().get("https"),timeout=httpx.Timeout(18.0,connect=12.0),
                    limits=httpx.Limits(max_connections=24,max_keepalive_connections=20,keepalive_expiry=35))

root=Path(__file__).parent
story_xpath=(
    '//*[@id="story" or @id="project-description" or @id="project-story" or @id="campaign-story"]'
    '|//*[contains(concat(" ", normalize-space(@class), " "), " full-description ")'
    ' or contains(concat(" ", normalize-space(@class), " "), " project-description ")'
    ' or contains(concat(" ", normalize-space(@class), " "), " story-content ")'
    ' or contains(concat(" ", normalize-space(@class), " "), " story-main-content ")'
    ' or contains(concat(" ", normalize-space(@class), " "), " NS_projects__description_section ")'
    ' or contains(concat(" ", normalize-space(@class), " "), " js-project-description-content ")]'
)
no_script='.//text()[not(ancestor::style) and not(ancestor::script) and not(ancestor::noscript)]'
def one(job,fact):
    ident,year,route,q=job
    _,_,t,b,category,url,launch,origin=fact
    f,st,ln=q['filename'],int(q['offset']),int(q['length'])
    record={'native_id':ident,'launch_year':year,'route':route,'capture':q,
            'year_anchor_epoch':launch,'launch_source':origin}
    try:
        ref='https://data.commoncrawl.org/'+f
        headers={'Range':f'bytes={st}-{st+ln-1}','Accept-Encoding':'identity'}
        with http.stream('GET',ref,headers=headers) as res:
            if res.status_code!=206 or not res.headers.get('Content-Range','').startswith(f'bytes {st}-{st+ln-1}/'):
                raise ValueError(f'unexpected public archive range HTTP {res.status_code}')
            chunks=[]
            total=0
            for chunk in res.iter_raw():
                total += len(chunk)
                if total>ln:raise ValueError('archive range body longer than reported')
                chunks.append(chunk)
            if total!=ln:raise ValueError(f'archive range body length {total} != {ln}')
            raw=b''.join(chunks)
        dec=gzip.decompress(raw)
        record['warc_sha256']=sha256(dec).hexdigest()
        body=dec.split(b'\r\n\r\n',2)[-1]
        if body.startswith(b'\x1f\x8b'):body=gzip.decompress(body)
        page=html.fromstring(body)
        canonical=page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
        expected={route,pathkey(url)}
        archived_route=pathkey(canonical)
        title=tidy(page.xpath('string(//meta[@property="og:title"]/@content)') or page.xpath('string(//title)'))
        if archived_route not in expected or not title:
            record['status']='U:unconfirmed_canonical_route'
            return record
        nodes=page.xpath(story_xpath)
        if not nodes:
            record['status']='U:story_container_unavailable'
            record['page_root_description_markers']=sorted({n.get('id') for n in page.xpath('//*[@id]') if re.search(r'(?i)story|description|campaign',n.get('id') or '')})[:12]
            return record
        stories=[tidy(' '.join(t.strip() for t in n.xpath(no_script))) for n in nodes]
        story=(max(stories,key=len) if stories else '')[:60000]
        record.update(archive_canonical=archived_route,story_chars=len(story),creator_story_locator=story_xpath)
        if len(story)<180:
            record['status']='U:short_story'
            return record
        combined=(t or '')+' '+(b or '')+' '+story
        if RG.search(combined) or PROTECTED.search(combined):
            record['status']='U:possible_game_or_mixed_scope'
            return record
        description=(b or '')+' '+story
        v=evaluate(t,description,category,url) or classify_extra(t,description,category,url)
        if not v:
            test=classify((ident,year,t,description,category,url,'archived'),{})
            v=test if test.startswith('E:') else None
        if not v:
            ex=any_media(category,t,description,url) or explicit_deliverable(category,t,description,url)
            if ex:v='affirmative-format:'+ex[0]
        if not v:
            gm=clear_game(category,t,description,url)
            if gm:v='affirmative-game:'+gm[0]
        if v=='L:suit-deck':
            record.update(automated_rule=v,status='U:card_products_require_companion_use_review')
        else:
            record['status']='W:'+v if v else 'U:insufficient_affirmative_campaign_type'
    except Exception as e:
        record.update(status='U:source_request_failed',observed_error=str(e))
    return record

def main():
    job_limit=int(sys.argv[1])
    source=os.environ.get('HX_WARC_METADATA_PREFIX','recent')
    with gzip.open(root/f'{source}-plan.json.gz','rt') as f:
        plan=json.load(f)
    with gzip.open(root/f'{source}-meta.json.gz','rt') as f:
        facts={int(i):x for i,x in json.load(f).items()}
    prefix=sys.argv[2] if len(sys.argv)>2 else 'recent'
    done=set()
    for path in sys.argv[3:]:
        for row in map(json.loads,Path(path).read_text().splitlines()):done.add(row['native_id'])
    jobs=[j for j in plan['jobs'] if j[0] not in done][:job_limit]
    selected={'pool':plan['matched'],'index_sources':plan['index_sources'],'selected_jobs':len(jobs),'jobs':jobs}
    with gzip.open(root/f'{prefix}-selected.json.gz','wt') as f:
        json.dump(selected,f,ensure_ascii=False,separators=(',',':'))
    counts=Counter()
    print('selected',len(jobs),'of',plan['matched'],flush=True)
    with (root/f'{prefix}-results.jsonl').open('w') as stream, ThreadPoolExecutor(max_workers=int(os.environ.get("HX_WARC_THREADS","20"))) as pool:
        future=[pool.submit(one,job,facts[job[0]]) for job in jobs]
        for x in as_completed(future):
            row=x.result()
            stream.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
            stream.flush()
            counts[row['status']]+=1
            if sum(counts.values())%50==0:print(sum(counts.values()),dict(counts),flush=True)
    print('COMPLETE',dict(counts),flush=True)
if __name__=='__main__':main()
