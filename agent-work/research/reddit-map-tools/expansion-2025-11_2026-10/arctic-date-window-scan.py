import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
from threading import Event
import urllib.parse

parser = argparse.ArgumentParser()
parser.add_argument('start')
parser.add_argument('end')
parser.add_argument('--gaps-file')
parser.add_argument('--subreddit', default='Pathfinder2e')
parser.add_argument('--kind', choices=['posts','comments'])
parser.add_argument('--output', required=True, help='Private scratch NDJSON; it contains text of candidate records.')
parser.add_argument('--registry', default='agent-work/research/competitors/registry.json')
parser.add_argument('--workers', type=int, choices=[1, 2], default=1)
parser.add_argument('--window-hours', type=int, choices=range(1, 25), help='Override the initial slice size for this run.')
args = parser.parse_args()

def epoch(value):
    timestamp = datetime.fromisoformat(value)
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    return int(timestamp.timestamp())

start, end = map(epoch, (args.start, args.end))
if end <= start:
    parser.error('end must be later than start')
registry = json.loads(Path(args.registry).read_text())
dictionary = []
for entry in registry['entries']:
    names = [entry['name'], *entry.get('aliases', [])]
    url = urllib.parse.urlsplit(entry.get('url') or '')
    host = (url.hostname or '').removeprefix('www.')
    if host == 'play.google.com':
        names.extend(urllib.parse.parse_qs(url.query).get('id', []))
    elif host == 'docs.google.com':
        project = re.match(r'/[^/]+/d/[^/]+', url.path)
        if project:
            names.append(host + project.group())
    elif host in {'github.com', 'store.steampowered.com', 'foundryvtt.com', 'apps.apple.com', 'reddit.com', 'itch.io'}:
        path = url.path.rstrip('/')
        if path:
            names.append(host + path)
        elif entry['id'] == 'foundry-vtt' and host == 'foundryvtt.com':
            names.append(host)
    elif host:
        names.append(host)
    dictionary.append((entry['id'], [name for name in names if isinstance(name, str) and name.strip()]))
dictionary.append(('hexcrawl-ru', ['HexCrawl.ru', 'app.hexcrawl.ru']))
patterns = [(tool, re.compile(r'(?<!\w)(?:' + '|'.join(re.escape(v) for v in sorted(set(variants), key=len, reverse=True)) + r')(?!\w)', re.I)) for tool, variants in dictionary]
theme = re.compile(r'\b(?:hex(?:es|ploration|[ -]?(?:crawl(?:ing)?|map(?:s|ping)?|grid))?|regional map|overland map|wilderness map|Stolen Lands|Lost Mammoth Valley)\b', re.I)
utc = lambda epoch: datetime.fromtimestamp(epoch, timezone.utc).isoformat()
limited = Event()

def fetch(kind, lo, hi):
    if limited.is_set():
        return [], [dict(kind=kind, start=utc(lo), end=utc(hi), skipped='provider rate-limit backoff')]
    fields = 'id,author,created_utc,link_id,parent_id,body' if kind == 'comments' else 'id,author,created_utc,title,selftext,url,num_comments'
    query = urllib.parse.urlencode(dict(subreddit=args.subreddit, after=lo-1, before=hi, limit='auto', sort='asc', fields=fields))
    endpoint = f'https://arctic-shift.photon-reddit.com/api/{kind}/search?{query}'
    try:
        p = subprocess.run(['curl', '-sS', '--max-time', '15', '-w', '\n%{http_code}', endpoint], text=True, encoding='utf-8', errors='replace', capture_output=True, timeout=17)
        content, _, http = p.stdout.rpartition('\n')
        if p.returncode:
            return [], dict(kind=kind, start=utc(lo), end=utc(hi), error=p.stderr.strip()[:240])
        if http == '429':
            limited.set()
        try:
            response = json.loads(content)
        except ValueError:
            return [], [dict(kind=kind, start=utc(lo), end=utc(hi), http=http, error=content.strip()[:160])]
        data = response.get('data')
        if response.get('error') == 'Too many requests':
            limited.set()
        if not isinstance(data, list) or http != '200':
            return [], dict(kind=kind, start=utc(lo), end=utc(hi), http=http, error=response.get('error', 'No data list'))
        if len(data) >= 100 and hi-lo > 600:
            mid = (lo+hi)//2
            ra, aa = get((kind, lo, mid))
            rb, ab = get((kind, mid, hi))
            return ra+rb, aa+ab
        rows = [r for r in data if lo <= r['created_utc'] < hi]
        ids = sorted(r['id'] for r in rows)
        coverage = dict(kind=kind, start=utc(lo), end=utc(hi), rows=len(rows), returned=len(data), possible_cap=len(data)>=100, sorted_id_sha256=hashlib.sha256('\n'.join(ids).encode()).hexdigest())
        return rows, [coverage]
    except (subprocess.TimeoutExpired, KeyError, ValueError) as e:
        return [], [dict(kind=kind, start=utc(lo), end=utc(hi), error=str(e)[:240])]

def get(job):
    rows, coverage = fetch(*job)
    if isinstance(coverage, dict): coverage = [coverage]
    return rows, coverage

jobs = []
gaps = json.loads(Path(args.gaps_file).read_text()) if args.gaps_file else {}
default_window_sizes = [('posts', 6), ('comments', 1)] if args.gaps_file else [('posts', 24), ('comments', 3)]
for kind, default_hours in default_window_sizes:
    if args.kind is not None and kind != args.kind:
        continue
    step = (args.window_hours or default_hours)*3600
    spans = [(epoch(w['start_utc']), epoch(w['end_exclusive_utc'])) for w in gaps.get(kind, [])] if args.gaps_file else [(start,end)]
    for first, last in spans:
        jobs.extend((kind, lo, min(last, lo+step)) for lo in range(first, last, step))

def process(job):
    rows, spans = get(job)
    kind = job[0]
    picks = []
    for row in rows:
        payload = ' '.join(str(row.get(key) or '') for key in ('title','selftext','url','body'))
        thematic = bool(theme.search(payload))
        matches = [tool for tool, pat in patterns if pat.search(payload)]
        if thematic or matches:
            picks.append(dict(row, thematic=thematic, tools=matches, kind=kind))
    return picks, spans

out = Path(args.output)
with ThreadPoolExecutor(max_workers=args.workers) as pool, out.open('x') as handle:
    for picks, spans in pool.map(process,jobs):
        handle.write(json.dumps(dict(coverage=spans,matches=picks),ensure_ascii=False)+'\n')
        handle.flush()
        print(json.dumps({'covered':sum(1 for s in spans if 'rows' in s),'failed':sum(1 for s in spans if 'error' in s),'rows':sum(s.get('rows',0) for s in spans),'matches':len(picks)}),flush=True)
