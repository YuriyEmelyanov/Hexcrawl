"""Re-read informative primary capture cases remaining after the screening."""
from warc2_preview import inspect
from warc3_review import root,json,ThreadPoolExecutor
if __name__=="__main__":
 reviewed=set()
 for n in ('0-720','720-1410'):
  for r in map(json.loads,(root/f'warc3-{n}.ndjson').open()):
   if r['status']=='insufficient_creator_witness' and r.get('story_characters',0)>500:
    reviewed.add(r['native_id'])
 jobs=[row for row in map(json.loads,(root/'warc3-jobs.ndjson').open()) if row[0] in reviewed]
 with ThreadPoolExecutor(max_workers=24) as pool, (root/'warc3-preview.ndjson').open('w') as f:
  for row in pool.map(inspect,jobs):
   if row:f.write(json.dumps(row,ensure_ascii=False)+'\n')
