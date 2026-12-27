import os, glob, re, json, csv, hashlib, xml.etree.ElementTree as ET
from collections import Counter
ROOT='/tmp/dtrpg-pilot'
patterns={
 'direct_hex':r'(?<![a-z])hex-?craw(?:l|ls|ling|ler|ler[s]?)(?![a-z])',
 'Crows':r'(?<![a-z])crows(?![a-z])',
 'Mythic Bastionland':r'mythic-bastionland',
 'Knave':r'(?<![a-z])knave(?![a-z])',
 'Shadowdark':r'(?<![a-z])shadow-?dark(?![a-z])',
 'OSE':r'old-school-essentials|(?<![a-z])ose(?![a-z])',
 'WWN':r'worlds-without-number|(?<![a-z])wwn(?![a-z])',
 'Mausritter':r'(?<![a-z])mausritter(?![a-z])',
 'Dolmenwood':r'(?<![a-z])dolmenwood(?![a-z])',
 'The One Ring':r'the-one-ring|(?<![a-z])tor-2e(?![a-z])',
 'Forbidden Lands':r'forbidden-lands',
 'Twilight 2000':r'twilight-?2000|twilight-2-000',
 'Ashes Without Number':r'ashes-without-number',
}
seen={}; summary=[]; candidates=[]
for f in sorted(glob.glob(ROOT+'/sitemaps/*.xml'), key=lambda f:int(os.path.basename(f).split('.')[0])):
 try: root=ET.parse(f).getroot()
 except ET.ParseError: continue
 n=0; invalid=0; dup=0; dates=Counter()
 for rec in root.findall('./{*}url'):
  u=rec.find('./{*}loc').text
  m=re.search(r'/en/product/(\d+)/(.*)',u)
  if not m: invalid+=1; continue
  pid,slug=m.groups(); n+=1
  if pid in seen: dup+=1; continue
  seen[pid]=slug
  date=rec.findtext('./{*}lastmod'); dates[date]+=1
  tags=[name for name,pat in patterns.items() if re.search(pat,slug,re.I)]
  if tags: candidates.append(dict(listing_id=pid,url=u,title_slug=slug,lastmod=date,sitemap=os.path.basename(f),match=';'.join(tags),verification='candidate_only',classification='',badge='',paid_sales_min=''))
 summary.append(dict(file=os.path.basename(f),url='https://www.drivethrurpg.com/products_sitemap_'+os.path.basename(f),rows=n,invalid=invalid,duplicate_ids=dup,mod_dates=dict(dates),sha256=hashlib.sha256(open(f,'rb').read()).hexdigest()))
counts=Counter(k for c in candidates for k in c['match'].split(';'))
out=dict(expected_sitemaps=10,completed_sitemaps=len(summary),total_unique_canonical_product_ids=len(seen),sitemaps=summary,slug_candidate_count_unique=len(candidates),slug_candidates_by_slice=dict(counts),status='title-slug discovery, not evidence of compatibility, relevance or sales')
with open(ROOT+'/index-summary.json','w') as f: json.dump(out,f,indent=2,ensure_ascii=False)
with open(ROOT+'/candidates.csv','w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=['listing_id','url','title_slug','lastmod','sitemap','match','verification','classification','badge','paid_sales_min']);w.writeheader();w.writerows(candidates)
print(json.dumps(out,ensure_ascii=False,indent=2))
