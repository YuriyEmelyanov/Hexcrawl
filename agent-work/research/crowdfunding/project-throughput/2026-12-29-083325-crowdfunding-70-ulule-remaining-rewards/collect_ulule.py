"""Read public first-party Ulule project objects for a pinned existing native-ID queue."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts=[]
    def handle_starttag(self, tag, _attrs):
        if tag in {'p','br','li','h1','h2','h3','h4','div','ul','ol','section'}:
            self.parts.append('\n')
    def handle_endtag(self, tag):
        if tag in {'p','li','h1','h2','h3','h4','div','section'}:
            self.parts.append('\n')
    def handle_data(self, data):
        self.parts.append(data)
    def paragraphs(self):
        return [' '.join(x.split()) for x in ''.join(self.parts).splitlines() if x.strip()]

def parse(html):
    parser=Text()
    parser.feed(html)
    return parser.paragraphs()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cursor', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--per-second', type=float, default=3)
    parser.add_argument('--limit', type=int)
    args=parser.parse_args()
    ids=json.loads(args.cursor.read_text())
    assert len(set(ids))==len(ids)
    existing=set()
    if args.out.exists():
        existing={json.loads(x)['native_id'] for x in args.out.open() if x.strip()}
    ids=[x for x in ids if x not in existing]
    if args.limit is not None:
        ids=ids[:args.limit]
    lock=threading.Lock()
    stop=threading.Event()
    last=[0.0]
    def fetch(ident):
        if stop.is_set():
            return None
        with lock:
            time.sleep(max(0,last[0]+1/args.per_second-time.monotonic()))
            last[0]=time.monotonic()
        if stop.is_set():
            return None
        url=f'https://api.ulule.com/v1/projects/{ident}'
        request=Request(url,headers={'Accept':'application/json','User-Agent':'HexCrawlResearch/1.0'})
        try:
            with urlopen(request,timeout=10) as response:
                raw=response.read(2_000_000)
        except HTTPError as error:
            if error.code==429:
                stop.set()
            return {'native_id':ident,'source_url':url,'http_status':error.code,'failure':str(error),
                    'retry_after':error.headers.get('Retry-After')}
        except (URLError,TimeoutError) as error:
            return {'native_id':ident,'source_url':url,'failure':str(error)}
        try:
            obj=json.loads(raw)
        except (UnicodeError,ValueError):
            return {'native_id':ident,'source_url':url,'failure':'Invalid or oversized JSON response'}
        if obj.get('id')!=ident:
            return {'native_id':ident,'source_url':url,'failure':'Native identity mismatch'}
        lang=obj.get('lang') or 'fr'
        if lang not in ('fr','en','es','de','it','nl','pt','ca'):
            lang='fr'
        fields={}
        for prefix in ('name','subtitle','description','description_funding'):
            key=prefix+'_'+lang
            if not obj.get(key):
                key=prefix+'_fr' if obj.get(prefix+'_fr') else prefix+'_en'
            value=obj.get(key) or ''
            fields[prefix]={'source_field':key,'paragraphs':parse(value)}
        def reward_text(value):
            if isinstance(value, dict):
                value = value.get(lang) or value.get('fr') or value.get('en') or ''
            return parse(value) if isinstance(value, str) else []
        offers = []
        for pos, reward in enumerate(obj.get('rewards') or [], 1):
            if not isinstance(reward, dict):
                continue
            fields_present = [key for key in reward if key.startswith(('description', 'title', 'content'))]
            description = reward.get('description') or reward.get('description_' + lang) or reward.get('description_fr') or reward.get('content')
            offers.append({'position': pos, 'id': reward.get('id'),
                           'titles': reward_text(reward.get('title') or reward.get('title_' + lang)),
                           'paragraphs': reward_text(description),
                           'text_keys': sorted(fields_present)})
        return {'native_id':ident,'source_url':url,'http_status':200,'body_sha256':sha256(raw).hexdigest(),
                'title':' '.join(fields['name']['paragraphs']),'pitch':' '.join(fields['subtitle']['paragraphs']),
                'launch_utc':obj.get('date_start'),'deadline_utc':obj.get('date_end'),
                'canonical_url':obj.get('absolute_url'),'status':obj.get('status'),
                'finished':obj.get('finished'),'is_cancelled':obj.get('is_cancelled'),
                'goal_raised':obj.get('goal_raised'),'supporters_count':obj.get('supporters_count'),
                'amount_raised':obj.get('amount_raised'),'currency':obj.get('currency'),
                'fields':{k:v for k,v in fields.items() if k.startswith('description')},
                'reward_details':offers,
                'reward_titles':[r.get('title') or r.get('title_fr') or r.get('title_en') for r in obj.get('rewards') or []]}
    with ThreadPoolExecutor(max_workers=8) as pool, args.out.open('a') as out:
        for i,row in enumerate(pool.map(fetch,ids),start=1):
            if row is None:
                continue
            out.write(json.dumps(row,ensure_ascii=False)+'\n')
            if i%20==0 or row.get('failure'):
                out.flush()
            if i%100==0:
                print(i, 'attempted',flush=True)
    if stop.is_set():
        print('HTTP 429 received; requests paused',flush=True)

if __name__=='__main__':
    main()
