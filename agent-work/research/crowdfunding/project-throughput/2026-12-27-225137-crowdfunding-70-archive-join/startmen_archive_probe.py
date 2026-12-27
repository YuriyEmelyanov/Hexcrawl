"""Audit preserved aggregator catalog pages and their original platform links."""
from collections import Counter
import concurrent.futures
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urlencode,urlsplit
from urllib.request import urlopen

out=Path('batch70/next44')
index="https://web.archive.org/cdx/search/cdx?"
scope={'url':'thestartman.ru/*','from':'2014','to':'2019','output':'json','filter':'statuscode:200','collapse':'urlkey','limit':10000}
checks={
 'index':index+urlencode(scope),
 'home_20170423':'https://web.archive.org/web/20170423065113id_/http://thestartman.ru/',
 'stats_20170423':'https://web.archive.org/web/20170423065113id_/http://thestartman.ru/stats',
 'robots_20170423':'https://web.archive.org/web/20170423065113id_/http://thestartman.ru/robots.txt',
 'sitemap_20170423':'https://web.archive.org/web/20170423065113id_/http://thestartman.ru/sitemap.xml',
}
class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[]
    def handle_starttag(self,tag,attrs):
        attr=dict(attrs)
        if tag in {'a','script','link','form'}:
            v=attr.get('href') or attr.get('src') or attr.get('action')
            if v: self.links.append(v)
def fetch(item):
    key,url=item
    row={'url':url}
    try:
        with urlopen(url,timeout=24) as r:
            row.update(status=r.status,final_url=r.url,content_type=r.headers.get('Content-Type'))
            b=r.read(2800000)
            if key=='index':
                j=json.loads(b); assert isinstance(j,list) and j[0][0]=='urlkey'
                (out/'startmen-index.json').write_bytes(b)
                row.update(rows=len(j)-1,sections=dict(Counter(urlsplit(x[2]).path.strip('/').split('/')[0] for x in j[1:])))
            else:
                h=b.decode('utf-8',errors='replace')
                (out/(key+'.html')).write_bytes(b)
                p=Links();p.feed(h)
                row.update(size=len(b),links=list(dict.fromkeys(p.links))[:400])
    except Exception as e:
        row['error']=str(e)
    return key,row
with concurrent.futures.ThreadPoolExecutor() as p:
    rows=dict(p.map(fetch,checks.items()))
(out/'startmen-catalog-audit.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+"\n")
