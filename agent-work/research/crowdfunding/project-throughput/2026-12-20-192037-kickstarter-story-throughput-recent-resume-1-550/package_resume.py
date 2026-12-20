"""Pack only new native IDs from the two interrupted WARC passes."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import itertools
import json
import sys

root=Path(__file__).parent
kind,start,end=sys.argv[1:]
assert kind in {'recent','extra'}
start,end=int(start),int(end)
base_file='recent-saved-4355.jsonl' if kind=='recent' else 'extra-saved-2069.jsonl'
def read(filename, begin=0, stop=None):
    with (root/filename).open() as f:
        return list(map(json.loads,itertools.islice(f,begin,stop)))
original=read(base_file)
old=set(x['native_id'] for x in original)
if kind=='recent':
    old.update(x['native_id'] for x in read('recent-pilot-results.jsonl'))
    never_repeat={x['native_id'] for x in read('recent-skip-for-bulk.jsonl')}
else:
    never_repeat=set()
before=set(x['native_id'] for x in original) | never_repeat
prefix=read(kind+'-resume-results.jsonl',0,end)
rows=prefix[start:end]
ids=set(x['native_id'] for x in prefix)
assert len(ids)==len(prefix)==end and len(rows)==end-start
assert not ids & before
with gzip.open(root/f'{kind}-plan.json.gz','rt') as f:
    plan=json.load(f)
plan_ids=set(j[0] for j in plan['jobs'])
assert len(plan_ids)==plan['matched'] and (ids|old)<=plan_ids
by_year=defaultdict(Counter)
for row in rows:
    by_year[row['launch_year']][row['status']]+=1
stats=Counter(row['status'] for row in rows)
ledger=root/f'{kind}-resume-{start+1}-{end}-ledger.json.gz'
ledger.write_bytes(gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode(),mtime=0))
summary={'reviewed':sum(v for k,v in stats.items() if k.startswith('W:')),
         'attempted':len(rows),'by_year':by_year,'counts_by_status':stats,'read_log_range':[start,end],
         'archive_pool_unique':len(plan_ids),'archive_pool_unique_attempted':len(ids|old),
         'unattempted':len(plan_ids)-len(ids|old),'ledger_sha256':sha256(ledger.read_bytes()).hexdigest()}
print(json.dumps(summary,ensure_ascii=False))
