from pathlib import Path
from lxml import html
from urllib.parse import urlparse,unquote
from collections import defaultdict, Counter
import json,re,hashlib
def key(url):
 u=unquote(urlparse(url).path)
 m=re.fullmatch(r"/projects/([^/]+)/([^/?#]+)/?",u)
 return '/'.join(k.casefold() for k in m.groups()) if m and '{{' not in u else None
def txt(d):return ' '.join(' '.join(d.itertext()).split())
def parse(path):
 b=path.read_bytes();doc=html.fromstring(b.decode('utf-8','replace')); cards=[]
 for c in doc.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," project-card ")]'):
  links=list((k,a.get('href'),txt(a)) for a in c.xpath('.//a[@href]') if (k:=key(a.get('href'))))
  if not links:continue
  k,u,t=max(links,key=lambda a:len(a[2]))
  project_images=list({m[1] for l in c.xpath('.//img/@src') if (m:=re.search('/uploads/project/photo/(\\d+)/',l))})
  blurb=' '.join(' '.join(c.xpath('./p//text()')).split())
  cards.append(dict(title=t,path=k,url=u,desc=blurb,photo_ids=project_images,end=c.xpath('.//*[@data-end_time]/@data-end_time')[:1]))
 return dict(file=path.name, title=' '.join(doc.xpath('//title/text()')).strip(),sha256=hashlib.sha256(b).hexdigest(),cards=cards,modes=sorted(set(doc.xpath('//*[@data-projects_url]/@data-projects_url'))))
home=[parse(p) for p in sorted(Path('boomarchive').glob('home-*.html'))]
cat=[parse(p) for p in sorted(Path('boomarchive').glob('catalogue-*.html'))]
lookup={r[1]:r[2] for r in json.loads(Path('boomarchive/catalog-selected.json').read_text())}
for row in cat:
 t=row['file'].split('-')[-1].split('.')[0]
 row['native_index']=lookup[t]
published=defaultdict(set)
photo=defaultdict(set)
revs=defaultdict(set)
for q in home+cat:
 t=q['file'].split('-')[-1][:14]
 if not t.startswith('2012'):continue
 for r in q['cards']:
  published[r['path']].add(t)
  for pid in r['photo_ids']:
   photo[pid].add(r['path']); revs[r['path']].add(pid)
cdx=defaultdict(set)
for p in Path('boomarchive').glob('projects-2012*.json'):
 for row in json.loads(p.read_bytes())[1:]:
  if row[3]!='text/html': continue
  path=unquote(urlparse(row[2]).path)
  if m:=re.match(r'/projects/([^/]+)/([^/?]+)/?',path):
   k=m[1].casefold()+'/'+m[2].casefold()
   cdx[k].add(row[1][:8])
core={'home':len(home),'catalog_pages':len(cat),'project_paths_in_curated_cards_2012':len(published),'distinct_project_photo_ids':len(photo),'cards_without_photo_id':sum(k not in revs for k in published),'paths_mapping_to_multiple_photo_ids':sum(len(v)>1 for v in revs.values()),'photo_ids_with_multiple_paths':sum(len(v)>1 for v in photo.values()),'cdx_path_families_2012':len(cdx),'both_sources':len(published.keys()&cdx.keys()),'homepage_and_discover_only_paths':len(published.keys()-cdx.keys()),'cdx_only_paths':len(cdx.keys()-published.keys())}
Path('boomarchive/ledger.json').write_text(json.dumps({'counts':core,'home':home,'catalog':cat,'cdx_only_paths':sorted(cdx.keys()-published.keys())},ensure_ascii=False,indent=2))
print(core)
for x in cat:
 if '/categories/games' in x['native_index']:
  print(x['file'],x['title'],len(x['cards']), sorted({c['title'] for c in x['cards']}))
