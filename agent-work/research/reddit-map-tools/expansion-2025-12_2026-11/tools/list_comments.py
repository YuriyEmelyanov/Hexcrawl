"""Compare two Arctic Shift comment listings for each exact UTC interval."""

import argparse
import concurrent.futures
import json
import pathlib
import subprocess
import urllib.parse

parser = argparse.ArgumentParser()
parser.add_argument('input', type=pathlib.Path)
parser.add_argument('output', type=pathlib.Path)
parser.add_argument('--workers', type=int, default=4)
parser.add_argument('--subreddit', required=True)
parser.add_argument('--floor', type=int, default=600)
parser.add_argument('--prior-file', type=pathlib.Path, help='Previously observed IDs indexed by half-hour UTC bucket.')
args = parser.parse_args()
args.output.mkdir(exist_ok=True)

def request(lo, hi, direction):
    query = urllib.parse.urlencode(dict(subreddit=args.subreddit, after=lo-1, before=hi,
        sort=direction, limit=100, fields='id,subreddit,created_utc,body,author,link_id,parent_id'))
    url = 'https://arctic-shift.photon-reddit.com/api/comments/search?' + query
    p = subprocess.run(['curl', '-sS', '--max-time', '12', '-w', '\n%{http_code}', url],
        capture_output=True, text=True)
    if p.returncode:
        return [], None, p.stderr.strip()[:200]
    body, _, status = p.stdout.rpartition('\n')
    try:
        result = json.loads(body)
    except ValueError:
        return [], None, f'HTTP {status}: invalid JSON response'
    data = result.get('data')
    if status != '200' or not isinstance(data, list):
        return [], None, f"HTTP {status}: {result.get('error', 'archive data missing')}"
    rows = [r for r in data if r.get('id') and lo <= int(r.get('created_utc', 0)) < hi
            and str(r.get('subreddit','')).casefold() == args.subreddit.casefold()]
    return rows, len(data), None

def inventory(path):
    found = {}
    for file in sorted(path.glob('*.json')):
        for row in json.loads(file.read_text()).get('rows', []):
            if row.get('id'):
                found[row['id']] = row
    return found

prior_ids = json.loads(args.prior_file.read_text()) if args.prior_file else {}
known_by_slot = {int(bucket): ids for bucket, ids in prior_ids.items()}

def run(window):
    lo, hi = window['from_epoch'], window['to_epoch_exclusive']
    path = args.output / f'{lo}.json'
    if path.exists():
        return
    rows, leaves, attempts = {}, [], []
    def visit(left, right):
        by_dir = {d: request(left, right, d) for d in ['asc','desc']}
        sets = {d:{r['id'] for r in item[0]} for d,item in by_dir.items()}
        for item in by_dir.values():
            for row in item[0]:
                if row.get('body') not in [None,'','[removed]','[deleted]'] or row['id'] not in rows:
                    rows[row['id']] = row
        known = {k for slot in range(left//1800, (right-1)//1800+1)
                 for k,t in known_by_slot.get(slot, {}).items() if left <= t < right}
        known.update(k for k,r in rows.items() if left <= int(r['created_utc']) < right)
        missing = sorted(known - (sets['asc'] & sets['desc']))
        errors = {d:item[2] for d,item in by_dir.items() if item[2]}
        good = not errors and all(item[1]<100 for item in by_dir.values()) and sets['asc']==sets['desc'] and not missing
        leaf = dict(from_epoch=left,to_epoch_exclusive=right,asc=by_dir['asc'][1],desc=by_dir['desc'][1],
                    verified=good,errors=errors,ids=sorted(sets['asc']|sets['desc']),
                    asc_only=sorted(sets['asc']-sets['desc']),desc_only=sorted(sets['desc']-sets['asc']),
                    prior_or_current_ids_not_reproduced=missing)
        if not good and right-left > args.floor:
            attempts.append(leaf)
            midpoint = (left + right) // 2
            visit(left, midpoint)
            visit(midpoint, right)
        else:
            leaves.append(leaf)
    visit(lo,hi)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(dict(community=args.subreddit,kind='comments',lo=lo,hi=hi,
        leaves=leaves,attempts=attempts,rows=list(rows.values())),ensure_ascii=False))
    temporary.replace(path)
    print(lo, len(rows), sum(not x['verified'] for x in leaves), flush=True)

with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
    list(pool.map(run,json.loads(args.input.read_text())))
