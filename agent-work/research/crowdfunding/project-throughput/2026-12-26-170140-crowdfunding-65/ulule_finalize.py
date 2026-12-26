import json
from pathlib import Path
import sys
sample, eligible, verdicts = map(Path, sys.argv[1:4])
records=lambda p:[json.loads(line) for line in p.read_text().split("\n") if line.strip()]
screened=records(sample)
witness={r['native_id']:r for r in records(eligible)}
decisions=json.loads(verdicts.read_text())
seen=set()
for j,rec in enumerate(screened,1):
    if str(j) not in decisions or rec['native_id'] not in witness: continue
    assert rec==witness[rec['native_id']]
    assert rec['native_id'] not in seen
    seen.add(rec['native_id'])
    print(json.dumps({**rec,'rule':decisions[str(j)],'status':'excluded_explicit_non_target_offer'},ensure_ascii=False))
