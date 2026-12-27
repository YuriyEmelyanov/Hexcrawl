"""Reproduce the conservative screening of archived Kickstarter campaign descriptions."""
import csv
import gzip
import hashlib
import json
import re
import sqlite3
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).parent
KS = re.compile(r'^https?://(?:www\.)?kickstarter\.com/projects/[^/]+/[^/?#]+/?(?:[?#].*)?$',re.I)
PROTECT = re.compile(r"""(?ix)
    \b(?:hexcrawl\w*|hex[\s-]*(?:crawl\w*|map\w*|grid\w*|til(?:e|ing)\w*|agon\w*|es|field\w*)|
      point[\s-]*crawl\w*|regional\s+maps?|wilderness\s+(?:map\w*|explor\w*|travel\w*)|
      overland|sandbox|cartograph\w*|west[\s-]*march\w*|world[\s-]*build\w*|fantasy\s+map\w*|
      (?:(?:d\s*&\s*d)|(?:d\s*and\s*d)|dnd|ttrpg\w*|(?:tt)?rpg\w*|jrpg\w*|osr|ose|5e|d20|pf2e)|
      role[\s-]*(?:play\w*|playing)|(?:tabletop|table[\s-]+top)|pathfinder|fate\s+core|
      dungeons?|dragon(?:s|lance)?|wizard(?:s|ry)?|bestiar\w*|monster\s+manual|
      dungeon\s+master|game\s+master|(?:adventure|campaign|game|core)\s+(?:book|module|supplement|setting|rules?|system)|
      gurps|traveller|savage\s+worlds|dark\s+sun|dungeon\s+crawl\s+classics|miniatures?|dice|figurine\w*|
      jeu[x]?\s+de\s+r[oô]le|rollenspiel\w*|rol(?:les)?\s+de\s+mesa|juegos?\s+de\s+rol|gioc[oh]\w*\s+di\s+ruolo|
      narrativ\w*\s+(?:game|adventure)|(?:create|explore|map)\s+(?:your\s+own\s+|a\s+)?(?:fantasy\s+|fictional\s+)?(?:world|region))\b
      |[гх]екс(?:агон|краул|карт|сетк|ов)|настольн\w*\s+(?:игр|ролев)|ролев\w*\s+игр|TRPG|桌上角色扮演|テーブルトーク
""")
AMBIGUOUS = re.compile(r'(?i)\b(?:game\w*|gaming|playable|playtest\w*|ruleset|interactive|fantasy|imaginary|map\w*|atlas|campaign\s+setting|adventure\s+guide|worldbuilding|quest|scenari\w*)\b')
ANCHORS = {
 'music': r'\b(?:album|EP|LP|vinyl|record(?:ing|s)?|songs?|band|orchestra|concert|tour|music\s+video|mixtape|choir|acoustic|guitar|jazz|piano|cello|musical\s+performance)\b',
 'film-video': r'\b(?:film(?:s|maker|making|ing)?|documentary|featurette|movie|short\s+film|web\s*series|episode|cinema|screenplay|production\s+of\s+a\s+film|TV\s+(?:show|series))\b',
 'food': r'\b(?:restaurant|cafe|café|coffee|beer|brewery|brewing|bakery|bread|cakes?|chocolat\w*|honey|tea|wine|food\s+truck|farm[\w-]*|catering|sauce|snack\w*|cheese|cook(?:book|ing)|recipes?)\b',
 'fashion': r'\b(?:shirts?|T-shirts?|footwear|shoes|boots|jewelry|jewellery|necklace|bracelet|watch|jeans|garments?|apparel|dress(?:es)?|clothing|swimwear|bags?|wallets?|sunglasses|jacket\w*|textiles?|socks?)\b',
 'dance': r'\b(?:danc(?:e|er|ers|ing)|ballet|choreograph\w*|performance|dance\s+company)\b',
 'theater': r'\b(?:theat(?:er|re)|stage\s+(?:show|production|performance)|musical|playwright|performance|shakespeare)\b',
 'photography': r'\b(?:photograph\w*|portrait\w*|camera|darkroom|photos?|photojournalism|photobook|lens(?:es)?)\b',
 'journalism': r'\b(?:journalism|journalist|reporting|documentary|investigative\s+(?:project|news)|news\s*(?:letter|room|article)|media\s+outlet)\b',
 'crafts': r'\b(?:knit\w*|crochet\w*|sewing|ceramics?|pottery|quilts?|woodwork\w*|candles?|stained\s+glass|weaving|prints?|taxidermy|handmade\s+(?:bowls?|vases?|soap))\b',
 'technology': r'\b(?:headphones|chargers?|keyboard|speaker|robot\w*|batter(?:y|ies)|solar\s+panel|3D\s+print\w*|headset|drone|camera|sensor|wearable|router|electronics|microphone|USB|Bluetooth|fitness\s+tracker)\b',
 'design': r'\b(?:furniture|lamps?|luggage|wallets?|tent|bicycle|helmet|motorcycle|desk|chairs?|packaging|notebook|water\s+bottle|pens?|backpack|shelves|mug|umbrella|toothbrush|kitchen\s+tool|charger|headphones|wristwatch)\b',
 'art': r'\b(?:gallery|art\s+installation|paintings?|exhibition|sculptur\w*|watercolor|oil\s+on\s+canvas|museum|mural|art\s+prints?)\b',
 'comics': r'\b(?:graphic\s+novel|comic\s*(?:book|strip|series|issue|anthology)|web\s*comic|manga)\b',
 'publishing': r'\b(?:cookbook|recipes|biography|autobiography|memoirs?|novel(?:la|s)?|poems?|poetry|journalism|history\s+of|picture\s+book|children\x27s\s+book|travelogue|graphic\s+novel)\b',
}
REJECT = {k:re.compile(v,re.I) for k,v in ANCHORS.items()}
DIGITAL = re.compile(r'(?i)\b(?:video\s*games?|PC\s+games?|iOS\s+(?:and\s+Android|games?)|Steam\s+(?:Greenlight|Early Access)|MMO(?:RPG)?|mod\s+support|video\s+game\s+console|PlayStation|Xbox|Nintendo\s+Switch)\b')
PHYSICAL_GAME = re.compile(r'(?i)\b(?:table[\s-]*top|(?:card|board|dice)\s+game|print\s*(?:and|&)\s*play|miniature|pen[\s-]*(?:and|&)\s*paper|physical\s+(?:game|copy|edition))')
TO_STRONG = re.compile(r'(?i)hex[\s-]*(?:crawl|agonal|map|grid|tiles?|es\b)|point[\s-]*crawl|overland|wilderness\s+explor|regional\s+map|west[\s-]*march')
CONTEXT = re.compile(r'(?i)ttrpg|rpg|rollenspiel|role[\s-]*play|dungeon|campaign|\b5e\b|pathfinder|tabletop|d\s*&\s*d|fantasy|setting|hex[\s-]*crawl')
def tidy(s):
    return ' '.join(unicodedata.normalize("NFKC",s or '').split())
def route(u):
    return '/'.join(unquote(urlsplit(u).path).lower().split('/')[:4]).rstrip('/')
def classify(row, old):
    i,y,t,b,c,u,s=row
    t,b=tidy(t),tidy(b)
    if i in old:
        return old[i]['verdict']
    root=c.split('/')[0] if c else ''
    if len(t)<3 or len(b)<30 or len(re.findall(r'[^\W\d_]+',b))<5 or not u or not KS.match(u):
        return 'U1'
    body=t+' '+b
    if sum(ord(x)>127 and x.isalpha() for x in body) > sum(x.isalpha() for x in body)*.15:
        return 'U2'
    if TO_STRONG.search(body) and CONTEXT.search(body):
        return 'U3'
    if PHYSICAL_GAME.search(body) or (root=='games' and c!='games/video games' and c!='games/video-games'):
        return 'U4'
    if DIGITAL.search(body) and not re.search(r'(?i)\b(?:table|print|role[\s-]*playing\s+system|paper|regional map|world[\s-]*build|hex[\s-]*crawl|cartograph)\w*', body):
        return 'D'
    if PROTECT.search(body) or AMBIGUOUS.search(body):
        return 'U5'
    if root in REJECT and REJECT[root].search(body):
        return 'E:'+root
    return 'U6'

def berkeley(path):
    with sqlite3.connect(f'file:{path}?mode=ro&immutable=1',uri=True) as db:
        cats=dict(db.execute('select id,slug from category'))
        for i,ts,t,b,c,u,s in db.execute('select id,launched_at,name,blurb,category_id,url_project,state from project'):
            if ts:
                y=datetime.fromtimestamp(ts,timezone.utc).year
                yield i,y,t,b,cats.get(c),u,s

def robots(paths):
    for path in paths:
        with gzip.open(path,'rt') as f:
            for line in f:
                if not line.strip(): continue
                d=json.loads(line)
                d=d.get('data',d)
                for k in d.get('projects',[d]):
                    if not k.get('launched_at') or not k.get('id'):continue
                    y=datetime.fromtimestamp(int(k['launched_at']),timezone.utc).year
                    category=k.get('category') or {}
                    c=category.get('slug') if isinstance(category,dict) else category
                    u=(k.get('urls') or {}).get('web',{}).get('project')
                    yield int(k['id']),y,k.get('name'),k.get('blurb'),c,u,k.get('state')
def read_previous(paths):
    out=set()
    for path in paths:
        with gzip.open(path,'rt') as f:
            for line in f:
                i,v=line.rstrip('\n').split('\t')
                if not v.startswith('U'):
                    out.add(int(i))
    return out

def review(rows,start,end,historical,previous,prefix):
    seen=set()
    results=defaultdict(list)
    candidates=defaultdict(list)
    stats=defaultdict(Counter)
    samples=defaultdict(list)
    for i,y,t,b,c,u,s in rows:
        if not start<=y<=end: continue
        st=stats[y]
        st['source_rows']+=1
        if i in seen:
            st['duplicate_native_id']+=1
            continue
        seen.add(i)
        if i in previous:
            st['already_reviewed']+=1
            continue
        saved=historical.get(route(u)) if u else None
        old={i:saved} if saved and saved.get('year')==y else {}
        verdict=classify((i,y,t,b,c,u,s),old)
        st[verdict]+=1
        results[y].append((i,verdict))
        if verdict in ('U3','U4','U5') or i in old:
            if verdict=='U3' or i in old or ((c or '').startswith('games') and CONTEXT.search((t or '')+' '+(b or ''))):
                candidates[y].append({'id':i,'verdict':verdict,'title':t,'blurb':b,'category':c,'url':u,'state':s,'historical':old.get(i)})
        samples[(y,verdict)].append((hashlib.sha256(str(i).encode()).hexdigest()[:10],i,t,b,c,u,s))
    summary={}
    for y,st in sorted(stats.items()):
        fname=f'{prefix}-{y}.tsv.gz'
        with (ROOT/fname).open('wb') as dest:
            with gzip.GzipFile(fileobj=dest,filename='',mode='wb',mtime=0) as f:
                for i,v in sorted(results[y]):
                    f.write(f'{i}\t{v}\n'.encode())
        st['ledger_rows']=len(results[y])
        st['reviewed']=sum(1 for _,v in results[y] if not v.startswith('U'))
        st['unresolved']=st['ledger_rows']-st['reviewed']
        st['historical_carried']=st['H:include']+st['H:exclude']
        st['new_reviewed']=st['reviewed']-st['historical_carried']
        st['sha256_gzip']=hashlib.sha256((ROOT/fname).read_bytes()).hexdigest()
        summary[y]=dict(st)
        (ROOT/f'{prefix}-candidates-{y}.json').write_text(json.dumps(candidates[y],ensure_ascii=False))
    sample={f'{y}/{v}':sorted(values)[:10] for (y,v),values in samples.items()}
    (ROOT/f'{prefix}-sample.json').write_text(json.dumps(sample,ensure_ascii=False))
    (ROOT/f'{prefix}-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
    print({y:(s['source_rows'],s['new_reviewed'],s['unresolved'],s['historical_carried']) for y,s in summary.items()})
if __name__=='__main__':
    source,start,end,prefix,*paths=sys.argv[1:]
    history=json.loads((ROOT/'historic.json').read_text())
    previous=read_previous(sorted(ROOT.glob('ks-db-*.tsv.gz'))) if source=='webrobots' else set()
    rows=berkeley(paths[0]) if source=='berkeley' else robots(paths)
    review(rows,int(start),int(end),history,previous,prefix)
