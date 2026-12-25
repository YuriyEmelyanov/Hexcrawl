"""Review previously untouched native Kickstarter captures using creator story and rewards."""
import gzip,json,re,sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.request import Request,urlopen
from lxml import html
from review_stock import classify,canon,root
import review_profile

BASE='https://data.commoncrawl.org/'
STORY='//*[contains(concat(" ", normalize-space(@class), " "), " full-description ")]|//*[@id="project-description"]'
REWARD='//*[contains(concat(" ", normalize-space(@class), " "), " pledge__reward-description ")]'
GATE=re.compile(r'(?i)\b(?:role[\s-]*playing|ttrpg|rpg|game\s+masters?|referee\s+tool|dungeons?\s*(?:&|and)\s*dragons|osr|sandbox|wild(?:erness)?\s+travel|crawl\w*|hex(?:es|agonal|map|crawl|grid)?|regional\s+map|map\s*(?:edit|generat|mak)\w*|cartograph\w*|campaign\s+setting|worldbuilding\s+tool|game\s+master|5th\s+edition|5e|adventure\s+module|skill\s+checks?|pen\s+and\s+paper|juego\s+de\s+rol|jeu\s+de\s+r[ôo]les?)\b')
PLAYERS=re.compile(r'(?i)\b(?:[1-9]\d?\s*(?:to|[-–])\s*[1-9]\d?|[1-9]\d?|two|three|four|five|six)\s+players?\b')
TABLE_GAME=re.compile(r'(?i)\b(?:card|board|deck.building|tile.placement|miniatures\s+battle|trick.taking|party)\s+game\b')
GOAL=re.compile(r'(?i)\b(?:wins?\s+the\s+game|win\s+(?:by|when|once|if)|victory\s+points|highest\s+score|the\s+winner\s+is|wins?\s+the\s+(?:round|match)|be\s+the\s+first\s+to|end\s+of\s+the\s+game)\b')
DIGITAL=re.compile(r'(?i)\b(?:for|on|to|available\s+on|releas\w*\s+on|download\s+from)\s+(?:the\s+)?(?:Steam|GOG|Windows|PCs?|Xbox|PlayStation|PS[345]|Nintendo\s+Switch|Android|iOS|App\s+Store)\b')
VIDEO=re.compile(r'(?i)\b(?:video[\s-]*game|first.person\s+shooter|3d\s+platformer|side.scrolling\s+platformer|point.and.click\s+computer\s+game|simulator|computer\s+game|visual\s+novel)\b')
MIX=re.compile(r'(?i)\b(?:print[\s-]*and[\s-]*play|board\s+game|card\s+game|table\s*top|physical\s+edition|5e|rpg\s+supplement|campaign\s+setting|virtual\s+tabletop|map\s+editor)\b')
PLEDGE=re.compile(r'(?i)\b(?:receive|a\s+(?:digital|physical|signed)\s+copy|a\s+copy\s+of|early\s+bird|pledge\s+level|digital\s+download|tickets?\s+to|you\s+get)\b')

def normalize(n):
    return ' '.join(' '.join(t.strip() for t in n.xpath('.//text()[not(ancestor::style) and not(ancestor::script)]')).split())

def exact_capture(locator):
    start=int(locator['offset'])
    size=int(locator['length'])
    end=start+size-1
    req=Request(BASE+locator['filename'],headers={'Range':f'bytes={start}-{end}','Accept-Encoding':'identity'})
    with urlopen(req,timeout=10) as r:
        if r.status!=206 or not r.headers.get('Content-Range','').startswith(f'bytes {start}-{end}/'):
            raise ValueError(f'wrong response range: {r.status}')
        compressed=r.read(size+1)
    if len(compressed)!=size:
        raise ValueError(f'wrong member length: {len(compressed)}')
    _,head,body=gzip.decompress(compressed).split(b'\r\n\r\n',2)
    if head.splitlines()[0].split()[1]!=b'200':
        raise ValueError('archived HTTP status differs from 200')
    if body.startswith(b'\x1f\x8b'):
        body=gzip.decompress(body)
    return html.fromstring(body),sha256(compressed).hexdigest()

def assess(job):
    key,date,url,title,blurb,category,capture,queue,position=job
    r={'platform':'Kickstarter','native_id':key,'launch_utc':date,'canonical_url':url,
       'title':title,'category':category,'capture':capture,'queue':queue,'queue_position':position}
    try:
        page,digest=exact_capture(capture)
        shown=page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
        if not canon(shown) or canon(shown) not in {canon(url),canon(capture['url'])}:
            return dict(r,status='unconfirmed_canonical_route')
        story_nodes=page.xpath(STORY)
        story=max((normalize(n) for n in story_nodes), key=len,default='')
        rewards=[normalize(n) for n in page.xpath(REWARD)]
        content=' '.join((title,blurb,story,*rewards))
        r['capture_sha256']=digest
        if GATE.search(content):
            return dict(r,status='retain_possible_ttrpg_or_hex')
        context=' '.join((title,blurb,story[:1700]))
        if category.split('/')[0]=='games':
            if len(story)>200 and (m:=TABLE_GAME.search(context)) and (n:=PLAYERS.search(content)) and (o:=GOAL.search(content)):
                return dict(r,status='excluded_explicit_fixed_table_game',witness=[m.group(),n.group(),o.group()],locator='creator description, player count and victory condition')
            if len(story)>200 and (m:=VIDEO.search(context)) and (n:=DIGITAL.search(content)) and not MIX.search(content):
                return dict(r,status='excluded_explicit_screen_game',witness=[m.group(),n.group()],locator='creator description and stated release platform')
        else:
            if len(story)>180 and (m:=review_profile.classify_text(title,story[:1350],category,True)):
                return dict(r,status='excluded_explicit_creator_story',witness=m,locator='first 1350 chars of creator description')
            for n,reward in enumerate(rewards,1):
                if len(reward)<40 or not PLEDGE.search(reward):
                    continue
                m=classify(title,reward,category)
                if m and m[0] in ('film','music','stage','explicit_software','print_media') and classify(title,blurb+' '+reward,category):
                    return dict(r,status='excluded_explicit_creator_reward',witness=m,locator=f'pledge description {n}')
        return dict(r,status='insufficient_creator_witness',story_characters=len(story),pledge_descriptions=len(rewards))
    except (OSError,ValueError,IndexError,html.etree.Error) as e:
        return dict(r,status='source_request_failed',observed_error=str(e))

if __name__=='__main__':
    a,b=map(int,sys.argv[1:])
    jobs=[json.loads(line) for line in (root/'warc-jobs.ndjson').open()][a:b]
    known=set()
    for name in ('kickstarter-early','kickstarter-later','profile-offers','prepared-offers','specific-early','specific-later','alternate-offers','multilingual-purpose','concrete-early','concrete-later'):
        path=root/(name+'.ndjson')
        if path.exists():
            known.update(json.loads(l)[0] for l in path.open())
    jobs=[j for j in jobs if j[0] not in known]
    count=Counter()
    with (root/f'warc-purposes-{a}-{b}.ndjson').open('w',encoding='utf-8') as out,ThreadPoolExecutor(max_workers=22) as pool:
        for record in pool.map(assess,jobs):
            out.write(json.dumps(record,ensure_ascii=False,separators=(',',':'))+'\n')
            count[record['status']]+=1
            if sum(count.values())%50==0:
                out.flush()
                print(count,flush=True)
    print(count,flush=True)
