from concurrent.futures import ThreadPoolExecutor
from warc2_review import *
def inspect(job):
 i,date,url,title,pitch,category,loc,queue,idx=job
 try:
  page,digest=exact_capture(loc)
  actual=page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
  if canon(actual)!=canon(url):return None
  tiers=[normalize(x) for x in page.xpath(tier_path)]
  story=max(map(normalize,page.xpath(story_path)),key=len,default="")
  if unambig.search(' '.join([title,pitch,story,*tiers])):return None
  return [i,date,url,title,pitch,category,loc,queue,idx,digest,story[:500],[(n,v[:190]) for n,v in enumerate(tiers,1) if len(v.split())>=6][:10]]
 except (OSError,ValueError,IndexError,html.etree.Error):return None
if __name__=="__main__":
 jobs=list(map(json.loads,(root/'warc2-jobs.ndjson').open()))
 with ThreadPoolExecutor(max_workers=28) as pool, (root/'warc2-preview.ndjson').open('w') as f:
  for row in pool.map(inspect,jobs):
   if row:f.write(json.dumps(row,ensure_ascii=False)+'\n')
