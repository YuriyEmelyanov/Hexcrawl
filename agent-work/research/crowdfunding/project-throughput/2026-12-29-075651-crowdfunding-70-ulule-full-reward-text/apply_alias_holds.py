"""Preserve title matches and near routes unless assessed as distinct launches."""
import json
from pathlib import Path
root=Path(__file__).parent
approved=set()
for item in json.loads((root/'alias-review.json').read_text()):
    if item['status']=='distinct_launches':
        ids=item['native_ids']
        approved.update(tuple(sorted((a,b))) for a in ids for b in ids if a!=b)
holds={}
credited={r['native_id'] for l in (root/'decisions.ndjson').open() if (r:=json.loads(l))}
pairs=[]
for line in (root/'alias-candidates.tsv').read_text().splitlines():
    a,b,signal,*rest=line.split('\t')
    a,b=int(a),int(b)
    if tuple(sorted((a,b))) in approved:
        continue
    for new_id,old_id in [(a,b),(b,a)]:
        if new_id in credited:
            holds.setdefault(new_id,set()).add(old_id)
    pairs.append({"native_ids":[a,b],"signal":signal,"status":"hold"})
out=root/'alias-holds.json'
out.write_text(json.dumps({str(i):sorted(ids) for i,ids in holds.items()},indent=2)+'\n')
print(len(pairs),"unresolved pairs,",len(holds),"decisions held")
