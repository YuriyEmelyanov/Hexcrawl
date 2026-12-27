"""Reopen exclusively rows for which independent archive DOM findings provide a new text path."""
import gzip
import json
import re
import sqlite3
import sys
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path

from pending import pending_ids
from recent_plan import pathkey

root = Path(__file__).parent
before = root.parent / 'hx1725'
empty_types = {'U:story_container_unavailable', 'U:short_story'}
source_prefix = int(sys.argv[1])
pending = pending_ids(include_story=True)
decided_early = set()
attempts = {}
stats = Counter()

def add(rows):
    for r in rows:
        native = r['native_id']
        if r['status'].startswith('W:'):
            decided_early.add(native)
        elif r['status'] in empty_types and r.get('capture') and native in pending:
            attempts[native] = r

for p in sorted(before.glob('story*-final.json')):
    add(json.loads(p.read_text()))
with (root/'batch-results.jsonl').open() as f:
    import itertools
    add(map(json.loads, itertools.islice(f,source_prefix)))
for native in decided_early:
    attempts.pop(native,None)

for name in ('recent','extra'):
    with gzip.open(root/f'{name}-plan.json.gz','rt') as f:
        for i,*_ in json.load(f)['jobs']:
            attempts.pop(i,None)
for name in ('explicit-matches.json','item-matches.json','game-matches.json','hex-all.json',
             'media-matches.json','catalog-matches.json','reward-purpose-matches.json','deliverable-pairs-matches.json'):
    p=root/name
    if not p.exists():
        continue
    for row in json.loads(p.read_text()):
        attempts.pop(row['id'] if isinstance(row,dict) else row[1],None)

db=sqlite3.connect('file:hx1430/rep/public-kickstarter.db?mode=ro&immutable=1',uri=True)
categories=dict(db.execute('select id,slug from category'))
matched=[]
metadata={}
for native,launch,title,blurb,category,url,creator,slug in db.execute(
        'select id,launched_at,name,blurb,category_id,url_project,creator_id,slug from project'):
    r=attempts.get(native)
    if not r or not launch or not title or not slug or not url:
        continue
    y=datetime.fromtimestamp(launch,timezone.utc).year
    route=r.get('route') or pathkey(r['capture']['url'])
    if y!=r['launch_year'] or route not in {pathkey(url),f'/projects/{creator}/{slug.lower()}'}:
        continue
    q=r['capture']
    if not all(q.get(k) for k in ('url','timestamp','filename','offset','length')):
        continue
    if not re.fullmatch(r'\d{14}',q['timestamp']):
        continue
    c=categories.get(category,'')
    matched.append([native,y,route,q])
    metadata[native]=[native,y,title,blurb,c,url,launch,['Berkeley SQLite project.id',native]]
    stats[r['status']]+=1
db.close()
matched.sort(key=lambda r:(-int(r[3]['timestamp'][:4]),sha256(str(r[0]).encode()).hexdigest()[:12]))
context={'first_pass_source':'Previously committed early archives plus the saved current-run completion-log prefix',
         'first_pass_current_prefix':source_prefix,'recovery_markup':['NS_projects__description_section','js-project-description-content'],
         'pending_record_reasons':stats}
with gzip.open(root/'replay-plan.json.gz','wt') as f:
    json.dump({'index_sources':context,'matched':len(matched),'jobs':matched},f,separators=(',',':'),ensure_ascii=False)
with gzip.open(root/'replay-meta.json.gz','wt') as f:
    json.dump(metadata,f,separators=(',',':'),ensure_ascii=False)
print(json.dumps({'matched':len(matched),**context},ensure_ascii=False))
