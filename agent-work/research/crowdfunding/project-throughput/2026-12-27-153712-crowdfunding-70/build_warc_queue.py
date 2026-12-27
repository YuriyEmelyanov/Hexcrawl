"""Find unrequested Kickstarter creator story captures for unresolved native IDs."""
import gzip
import json
from collections import Counter
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent.parent/'next9'))
import reconcile

repository, checkpoint, residual, destination = map(Path, sys.argv[1:])
root = repository/'agent-work/research/crowdfunding/project-throughput'
_, reviewed = reconcile.replay(repository, checkpoint)
pending = {int(r['native_id']):r for r in map(json.loads,residual.open())
           if ('Kickstarter',int(r['native_id'])) not in reviewed}

def locator(payload):
    return payload['filename'], int(payload['offset']), int(payload['length'])

attempted = set()
attempt_source_files = []
for path in sorted(root.glob('*/**/*')):
    name=path.name
    if not path.is_file() or 'kickstarter' not in (str(path).lower().replace(str(root).lower(),'')+' '+name.lower()):
        continue
    if not ('warc' in name or 'story' in name or 'story-throughput' in path.parent.name):
        continue
    if not name.endswith(('.json.gz','.jsonl','.ndjson','.ndjson.gz')) or 'plan' in name or 'queue' in name:
        continue
    try:
        with (gzip.open(path,'rt') if name.endswith('.gz') else path.open()) as file:
            if file.read(1)=='[':
                file.seek(0)
                data=json.load(file)
            elif name.removesuffix('.gz').endswith(('.ndjson','.jsonl')):
                file.seek(0)
                data=list(map(json.loads,file))
            else:
                continue
        targets=[locator(r['capture']) for r in data if isinstance(r,dict)
                 and {'filename','offset','length'} <= (r.get('capture') or {}).keys()]
        for row in data:
            if not isinstance(row,dict):
                continue
            uri=row.get('source_url') or ''
            location=row.get('source_locator') or {}
            prefix='https://data.commoncrawl.org/'
            if uri.startswith(prefix) and {'offset','length'} <= location.keys():
                targets.append((uri.removeprefix(prefix), int(location['offset']), int(location['length'])))
        if targets:
            attempt_source_files.append(str(path.relative_to(repository)))
            attempted.update(targets)
    except (ValueError,TypeError) as error:
        print(path,error,file=sys.stderr)

def route(url):
    return '/'.join(unquote(urlsplit(url).path).lower().rstrip('/').split('/')[:4])

plans = ('story-resume-plan.json.gz','recent-plan.json.gz','extra-plan.json.gz','earlytail-plan.json.gz')
selected, counts = {}, Counter()
for label in plans:
    path, = root.glob('*/'+label)
    plan=json.load(gzip.open(path,'rt'))
    for position,(native,year,archived_route,pointer) in enumerate(plan['jobs']):
        row=pending.get(int(native))
        if not row or str(row.get('launch_utc',''))[:4]!=str(year):
            counts['not_pending_with_same_year']+=1
            continue
        if locator(pointer) in attempted:
            counts['previously_requested_capture']+=1
            continue
        if route(row['canonical_url'])!=archived_route or route(pointer['url'])!=archived_route:
            counts['route_does_not_match_pending_inventory']+=1
            continue
        criterion=(year>2018, abs(year-int(pointer['timestamp'][:4])), pointer['timestamp'])
        if native not in selected or criterion < selected[native][0]:
            selected[native]=(criterion,(year,str(path.relative_to(repository)),position,native,archived_route,pointer))
out=sorted(selected.values(),key=lambda item:(item[0],item[1][3]))
destination.write_text(json.dumps([row for _,row in out]))
print(json.dumps({'unrequested_route_matches':len(out), 'by_launch_year':Counter(row[0] for _,row in out),'exclusions':counts,
                  'historically_requested_unique_ranges':len(attempted), 'source_ledgers':attempt_source_files},indent=2))
