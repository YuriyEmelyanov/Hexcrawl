"""Publish finite increments and keep the exact disjoint pool/cursor for archived creator text."""
from collections import Counter,defaultdict
from hashlib import sha256
from pathlib import Path
import gzip,json,sys,itertools
root=Path(__file__).parent
kind,start,end=sys.argv[1:]
start,end=int(start),int(end)
assert kind in {'recent-pilot','recent-bulk','extra-bulk','replay-bulk','earlytail-bulk'}
source=root/f'{kind}-results.jsonl'
with source.open() as f:
 rows=list(map(json.loads,itertools.islice(f,start,end)))
assert len(rows)==len({r['native_id'] for r in rows})==end-start
pool_kind=kind.split('-')[0]
with gzip.open(root/f'{pool_kind}-plan.json.gz','rt') as f:
 plan=json.load(f)
plan_ids=set(j[0] for j in plan['jobs'])
assert len(plan_ids)==plan['matched']
attempts={r['native_id'] for r in rows}
assert attempts<=plan_ids
if kind in {'recent-pilot','extra-bulk','replay-bulk','earlytail-bulk'}:
 with source.open() as f:all_records=list(map(json.loads,itertools.islice(f,end)))
 all_attempted=len({r['native_id'] for r in all_records})
 assert all_attempted==end
else:
 with (root/'recent-pilot-results.jsonl').open() as f:pilot=list(map(json.loads,f))
 pilot_resolved={r['native_id'] for r in pilot if r['status'].startswith('W:')}
 assert not pilot_resolved.intersection(attempts)
 with source.open() as f:all_bulk=list(map(json.loads,itertools.islice(f,end)))
 assert len(all_bulk)==len({r['native_id'] for r in all_bulk})
 all_attempted=len({r['native_id'] for r in pilot+all_bulk})
tag=f'{kind}-{start+1}-{end}'
ledger=root/f'{tag}-ledger.json.gz'
ledger.write_bytes(gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode(),mtime=0))
by=defaultdict(Counter)
for r in rows:by[r['launch_year']][r['status']]+=1
counts=Counter(r['status'] for r in rows)
ret={'reviewed':sum(v for k,v in counts.items() if k.startswith('W:')),'attempted':len(rows),'by_year':by,'counts_by_status':counts,
     'read_log_range':[start,end],'archive_pool_unique':len(plan_ids),'archive_pool_unique_attempted':all_attempted,'unattempted':len(plan_ids)-all_attempted,
     'ledger_sha256':sha256(ledger.read_bytes()).hexdigest()}
(root/f'{tag}-summary.json').write_text(json.dumps(ret,ensure_ascii=False,indent=2))
print(json.dumps(ret,ensure_ascii=False))
