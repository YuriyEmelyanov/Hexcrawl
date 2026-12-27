"""Find localized evidence of regional hexes in original campaign descriptions and tiers."""
from warc2_review import *
from collections import Counter
import unicodedata
flag=re.compile(r'\b(?:hex.crawl\w*|hexmaps?|hex.karte\w*|hex (?:map|grid|key|crawl|tiles?|terrain|region|sector|scale|sheet|system|locations?|filling)|hexagon(?:al|s)?|\d+ (?:mile|km).hex\w*|per hex|each hex|hexes|g[ée]n[ée]ration d.une carte|carte hexagonale|exploration de r[ée]gion)\b',re.I)
job_rx=re.compile(r'\b(?:hex|hexabenteuer|regional exploration|wilderness|dungeon master|procedural map|cartograph\w*|hexagonal (?:tiles?|grid)|sandbox|crawl|region map|hexmap|hexcrawl)\b',re.I)
known={1463295032,877781862,1641496181,291302403,112796176,357437209,1867986954}
def inspect(job):
 i,date,url,title,pitch,category,loc,queue,idx=job
 try:
  page,digest=exact_capture(loc)
  route=page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
  if canon(route)!=canon(url):return None
  tiers=[normalize(x) for x in page.xpath(tier_path)]
  story=max(map(normalize,page.xpath(story_path)),key=len,default="")
  if not story and not tiers:return None
  info=[('creator story',story)]+[(f"reward fragment {n}",v) for n,v in enumerate(tiers,1)]
  snippets=[(where,v[max(0,m.start()-120):m.end()+150]) for where,v in info for m in flag.finditer(v)][:14]
  if not snippets and i not in known:return None
  return dict(native_id=i,launch_utc=date,canonical_url=url,title=title,category=category,
     capture=loc,capture_sha256=digest,plan=queue,plan_offset=idx,
     potential_locators=snippets,summary=story[:480],principal_tiers=[p[:145] for p in tiers if len(p.split())>7][:4],status="candidate_requires_procedure")
 except (OSError,ValueError,IndexError,html.etree.Error):return None
if __name__=="__main__":
 jobs=[r for r in map(json.loads,(root/'warc3-jobs.ndjson').open()) if job_rx.search(r[3]+' '+r[4]) or r[0] in known]
 print('shots',len(jobs),flush=True)
 with ThreadPoolExecutor(max_workers=24) as pool, (root/'hex-offer-preview.ndjson').open('w') as f:
  for row in pool.map(inspect,jobs):
   if row:f.write(json.dumps(row,ensure_ascii=False)+'\n')
