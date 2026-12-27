from pathlib import Path
from lxml import html
from urllib.parse import urlparse,unquote,urljoin
from collections import defaultdict,Counter
import re,json,hashlib
def txt(d):return ' '.join(' '.join(d.itertext()).split())
def parse(path):
 b=path.read_bytes();doc=html.fromstring(b.decode('utf-8','replace'));cards={}
 for c in doc.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," project_item ")]'):
  links=c.xpath('.//*[contains(concat(" ",normalize-space(@class)," ")," title ")]//a[@href]')
  if not links:
   links=[a for a in c.xpath('.//a[@href]') if re.fullmatch(r'/[^/]+/',urlparse(a.get('href')).path)]
  if not links:continue
  link=links[0];u=urljoin('https://www.ulule.com',link.get('href'));key=unquote(urlparse(u).path).strip('/').casefold()
  if not key or "/" in key:continue
  image_ids=list({m[1] for l in c.xpath('.//img/@src') if (m:=re.search('/projects/\\d/\\d/\\d/(\\d+)/',l))})
  blurb=' '.join(' '.join(c.xpath('.//*[contains(@class,"description_home")]//text()')).split())
  tag=' '.join(' '.join(c.xpath('.//*[contains(@class,"sprite-tag")]//text()')).split())
  value=' '.join(' '.join(c.xpath('.//*[contains(concat(" ",normalize-space(@class)," ")," goal ")]//text()')).split())
  cards[key]=dict(name=txt(link),url=u,blurb=blurb,tag=tag,archive_image_ids=image_ids,funding_label=value)
 pages=sorted({key for key in doc.xpath('//a/@href') if '/projects/status' in key and re.search('/\\d+/?$',key)})
 return dict(ref=path.with_suffix('.url').read_text(),at=path.stem.split('-')[-1],sha256=hashlib.sha256(b).hexdigest(),title=' '.join(doc.xpath('//title/text()')).strip(),cards=cards,pagination=pages)
all=[parse(p) for p in sorted(Path('ularchive').glob('*.html')) if p.name.startswith(('home-','list-'))]
distinct={}
for x in all:
 if x['at'].startswith('2012'):continue
 if x['at'].startswith('2010'):
  for k,v in x['cards'].items():distinct.setdefault(k,dict(**v,ref=x['ref'],at=x['at']))
print(len(all),len(distinct))
for x in sorted(all,key=lambda x:x['at']):
 print(x['at'],len(x['cards']),x['title'],x['pagination'])
print('candidate:')
for k,x in distinct.items():
 if re.search(r'jeu|rpg|game|role|rôle|hex|carte|map',k+' '+x['name']+' '+x['blurb']+' '+x['tag'],re.I):print(k,x['name'],x['tag'],x['at'],x['blurb'][:150])
Path('ularchive/results.json').write_text(json.dumps({'listings':all,'unique_2010':distinct},ensure_ascii=False,indent=2))
