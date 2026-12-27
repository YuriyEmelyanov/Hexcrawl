"""Reopen the exact unattempted early archive rows after source transport recovers."""
from hashlib import sha256
from pathlib import Path
from datetime import datetime, timezone
import gzip
import itertools
import json
import sqlite3

from recent_plan import pathkey

root=Path(__file__).parent
before=root.parent/'hx1725'
p=json.loads((root/'batch-plan.json').read_text())
with (root/'batch-results.jsonl').open() as f:
    tried={i['native_id'] for i in map(json.loads,itertools.islice(f,13000))}
assert len(tried)==13000
pending={j[0]:j for j in p['jobs'] if j[0] not in tried}
metadata={}
db=sqlite3.connect('file:hx1430/rep/public-kickstarter.db?mode=ro&immutable=1',uri=True)
cats=dict(db.execute('select id,slug from category'))
for native,launch,title,blurb,c,url,creator,slug in db.execute(
        'select id,launched_at,name,blurb,category_id,url_project,creator_id,slug from project'):
    q=pending.get(native)
    if not q:continue
    assert q[1]==datetime.fromtimestamp(launch,timezone.utc).year
    assert q[2] in {pathkey(url),f'/projects/{creator}/{slug.lower()}'}
    metadata[native]=[native,q[1],title,blurb,cats.get(c,''),url,launch,['Berkeley SQLite project.id',native]]
db.close()
assert set(pending)==set(metadata)
context={'parent_source':'exact early archive current-run reading plan',
         'original_total':p['selected_jobs'],'committed_parent_attempts':len(tried),
         'parent_index_sources':p['index_sources'],
         'plan_sha256':sha256((root/'batch-plan.json').read_bytes()).hexdigest()}
with gzip.open(root/'earlytail-plan.json.gz','wt') as f:
    json.dump({'index_sources':context,'matched':len(pending),'jobs':list(pending.values())},f,separators=(',',':'),ensure_ascii=False)
with gzip.open(root/'earlytail-meta.json.gz','wt') as f:
    json.dump(metadata,f,separators=(',',':'),ensure_ascii=False)
print(json.dumps({'matched':len(pending),**context},ensure_ascii=False))
