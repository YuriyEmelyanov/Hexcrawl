"""Reproduce the two-source Kickstarter text join; require exact prior coverage before credit."""
import argparse
from collections import defaultdict, Counter
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import urlsplit

import pyarrow.parquet as pq

PARQUET_HASH = '1d8edd33e2c1f2ff4db74491554afbe454c0ae70c0e181430ff75639a00a992c'


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def canonical_route(url):
    parsed = urlsplit(url)
    if parsed.hostname not in {'www.kickstarter.com', 'kickstarter.com'}:
        return None
    match = re.fullmatch(r'/projects/([^/]+/[^/]+)/?', parsed.path, re.I)
    return match[1].casefold() if match else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive_directory', type=Path)
    parser.add_argument('parquet', type=Path)
    parser.add_argument('current_decisions', type=Path)
    parser.add_argument('exact_queue', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    base = args.archive_directory
    assert digest(args.parquet) == PARQUET_HASH
    table = pq.read_table(args.parquet, columns=['RESPONSE', 'SOURCE']).to_pylist()
    routes = defaultdict(list)
    for index, row in enumerate(table):
        if route := canonical_route(row['SOURCE']):
            routes[route].append((index, row))
    guard_file = base / 'credit-exclusion-with-current.json'
    reviewed = set(json.loads(guard_file.read_text()))
    further_reviewed = {json.loads(line)['native_id'] for line in args.current_decisions.read_text().splitlines() if line}
    latest_held = {row[0] for row in json.loads(args.exact_queue.read_text())}
    wanted = defaultdict(list)
    with sqlite3.connect(base / 'webrobots.sqlite') as archive:
        for record in archive.execute('select route,native_id,launched,title,source,line from listing'):
            route, *details = record
            if route in routes:
                wanted[route].append(details)
    candidates = {}
    totals = Counter()
    for route, records in routes.items():
        known = wanted[route]
        ids = {x[0] for x in known}
        if len(ids) != 1 or len(records) != 1:
            totals['unmatched_or_ambiguous'] += 1
            continue
        totals['matched_route'] += 1
        native_id, = ids
        index, item = records[0]
        if native_id in reviewed or native_id in further_reviewed:
            totals['covered_by_credit_guard'] += 1
            continue
        if len(item['RESPONSE'] or '') <= 200:
            totals['short_body'] += 1
            continue
        launch_epochs = {x[1] for x in known}
        if len(launch_epochs) != 1 or native_id in candidates:
            totals['identity_hold'] += 1
            continue
        launched = datetime.fromtimestamp(launch_epochs.pop(), tz=timezone.utc)
        if not (2010 <= launched.year <= 2026):
            totals['outside_years'] += 1
            continue
        candidates[native_id] = dict(
            platform='Kickstarter', native_id=native_id, canonical_url=item['SOURCE'],
            parquet_row=index, body_sha256=sha256(item['RESPONSE'].encode()).hexdigest(),
            launch_utc=launched.isoformat(), title=known[0][2],
            listing_refs=[{'source_archive_id':x[3], 'line':x[4]} for x in sorted(known)],
            seen_in_exact_current_queue=native_id in latest_held, prior_native_statuses=[],
        )
    for path in sorted(base.glob('*ks-*.tsv.gz')):
        with gzip.open(path, 'rt') as handle:
            for line, raw in enumerate(handle, 1):
                key, status, *_ = raw.rstrip('\n').split('\t')
                if int(key) in candidates:
                    candidates[int(key)]['prior_native_statuses'].append(
                        {'path':path.name.replace('__', '/'), 'line':line, 'verdict':status})
    for item in candidates.values():
        original = item['prior_native_statuses']
        item['status'] = 'hold_verify_exact_prior_coverage' if original and all(
            row['verdict'].startswith('U') for row in original) else 'hold_original_status_conflict'
    result = {
        'parquet_sha256': PARQUET_HASH, 'rows': len(table), 'exact_routes': len(routes),
        'prior_credit_guard_sha256': digest(guard_file), 'prior_credit_guard_size': len(reviewed),
        'additional_guard_sha256': digest(args.current_decisions), 'matched': dict(totals),
        'joined_candidates': len(candidates), 'credited': 0,
        'due_to': 'Published cumulative Kickstarter count exceeds the reconstructed exact guard. No fresh project is credited until its previous coverage is certified.',
        'candidates': list(candidates.values()),
    }
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')


if __name__ == '__main__':
    main()
