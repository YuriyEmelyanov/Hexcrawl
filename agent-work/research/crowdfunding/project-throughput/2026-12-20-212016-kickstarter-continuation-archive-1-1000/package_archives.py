"""Pack only finished exact WARC rows; keep transport failures outside the work cursor."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import itertools
import json
import sys
from review_archives import load_plan, before

root=Path(__file__).parent
start,end=map(int,sys.argv[1:])
def read(f,a,b):
    return list(map(json.loads,itertools.islice(f,a,b)))
with (root/'archive-results.jsonl').open() as f:
    whole=read(f,0,end)
assert len(whole)==end
assert len({r['native_id'] for r in whole})==len(whole)
batch=whole[start:]
reviewed=Counter()
observed=Counter()
replay=Counter()
by_year=defaultdict(Counter)
by_source=defaultdict(Counter)
finished=[]
failures=[]
for r in batch:
    s,k=r['source_queue'],r['status']
    if r.get('continuation')=='pending_transport':
        replay[s]+=1
        failures.append({'source_queue':s,'native_id':r['native_id'],'capture':r['capture'],'observed_error':r['observed_error']})
        continue
    finished.append(r)
    observed[s]+=1
    by_source[s][k]+=1
    by_year[r['launch_year']][k]+=1
    if k.startswith('W:'):
        reviewed[s]+=1
        assert r.get('warc_sha256') and r.get('archive_canonical') and r.get('story_chars',0)>=180
tag=f'archive-{start+1}-{end}'
def pack(data,name):
    f=root/(tag+name+'.json.gz')
    blob=gzip.compress(json.dumps(data,separators=(',',':'),ensure_ascii=False,sort_keys=True).encode(),mtime=0)
    f.write_bytes(blob)
    return sha256(blob).hexdigest()
statistics={
   'range':[start,end], 'raw_attempts':end-start,'finished_attempts':observed,'reviewed':reviewed,'reviewed_total':sum(reviewed.values()),
   'transport_retry_pending':replay,'by_source_and_verdict':by_source,'by_utc_year_and_verdict':by_year,
   'ledger_sha256':pack(finished,'-ledger'),'transport_sha256':pack(failures,'-transport')
}
print(json.dumps(statistics,ensure_ascii=False))
