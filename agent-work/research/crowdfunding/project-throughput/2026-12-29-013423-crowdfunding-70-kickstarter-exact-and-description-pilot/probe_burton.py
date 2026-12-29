"""Measure whether a public text dataset adds independently joinable Kickstarter pitches."""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3
import unicodedata

import pyarrow.parquet as pq

def normalized(text):
    return ' '.join(unicodedata.normalize('NFKC', str(text)).casefold().split())

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workspace', type=Path)
    parser.add_argument('index', type=Path)
    parser.add_argument('known', type=Path)
    parser.add_argument('historical_guard', type=Path)
    parser.add_argument('exact_cursors', nargs='+', type=Path)
    args = parser.parse_args()
    known = set(json.loads(args.known.read_text()))
    credit = set(json.loads(args.historical_guard.read_text()))
    exact = {int(row[0]) for path in args.exact_cursors for row in json.loads(path.read_text())}
    db = sqlite3.connect(args.index)
    index = defaultdict(dict)
    routes = defaultdict(set)
    dates = defaultdict(set)
    for native, launched, state, route, source, line, title, pitch in db.execute(
        'select native_id, launched, state, route, source, line, title, pitch from listing'
    ):
        route = route.casefold()
        slug = route.rsplit('/',1)[-1]
        dates[native].add(launched)
        routes[native].add(route)
        key = slug, normalized(title)
        row = (native, launched, state, route, source, line, title, pitch)
        if native not in index[key] or len(pitch) > len(index[key][native][-1]):
            index[key][native] = row
    counters = Counter()
    coverage = defaultdict(set)
    variants = []
    files = []
    for path in sorted(args.workspace.glob('burton-*.parquet')):
        table = pq.read_table(path)
        files.append({'file':path.name,'rows':table.num_rows,'sha256':sha256(path.read_bytes()).hexdigest()})
        for i, record in enumerate(table.to_pylist(), start=1):
            counters['dataset_rows'] += 1
            text = record.get('desc') or ''
            if len(text) >= 300:
                counters['description_length_at_least_300'] += 1
            slug = normalized(record['keywords'])
            title = normalized(record['name'])
            matched = index.get((slug,title),{})
            if len(matched) != 1:
                counters['missing_or_ambiguous_title_slug'] += 1
                continue
            native, launched, state, route, source, line, base_title, pitch = next(iter(matched.values()))
            if len(dates[native]) != 1 or len(routes[native]) != 1 or not (int(record['created_at']) <= launched < int(record['deadline'])):
                counters['launch_route_or_date_conflict'] += 1
                continue
            if (state not in ('successful','failed')) or (state=='successful') != (record['final_status']==1):
                counters['outcome_conflict_or_missing'] += 1
                continue
            coverage['exact_join'].add(native)
            if native not in known:
                coverage['outside_known_population_guard'].add(native)
                continue
            if native in credit:
                coverage['historical_credit_guard'].add(native)
                continue
            coverage['known_outside_partial_credit_guard'].add(native)
            if native in exact:
                coverage['on_exact_unresolved_cursor'].add(native)
            new = normalized(re.sub(r'"{3,}', '"', text))
            if new != normalized(text):
                coverage['quote_padding_or_escaped_source'].add(native)
            old = normalized(pitch)
            if len(new) < 70 or new==old or new in old or len(new)-len(old)<25:
                coverage['same_or_thin_pitch'].add(native)
                continue
            coverage['more_text_outside_partial_guard'].add(native)
            # Long values can be concatenated HTML/CSV fields or source variants.
            variants.append({'native_id':native,'title':base_title,'stocked_pitch':pitch,'independent_pitch':re.sub(r'"{3,}', '"', text),
                'dataset_file':path.name,'dataset_row':i,'canonical_url':'https://www.kickstarter.com/projects/'+route,
                'archive_source':source,'archive_line':line,'exact_queue_member':native in exact})
    result = {'counter_units':'raw rows in the three dataset splits', 'counts':dict(counters),
              'exact_join_units':'distinct native IDs', 'join_counts':{k:len(v) for k,v in coverage.items()},
              'candidate_rows':len(variants),'files':files,
              'source':'https://huggingface.co/datasets/james-burton/kick_starter_funding_all_text',
              'access':'public Parquet downloads', 'credited_launches':0, 'population_delta':0,
              'limits':['Dataset lacks a native ID, complete route and actual launch timestamp. Project-creation timestamp bounds launch but is not the launch date.',
                        'Use unique matching title and slug, exact creator-route/launch in Web Robots, an eligible date window and matching outcome.',
                        'Exact prior credits above the partial guard must be reconciled before counting outside the verified unresolved queue.',
                        'Review any new text for malformed import fields and a concrete authored deliverable.']}
    (args.workspace/'burton-probe.json').write_text(json.dumps(result,indent=2)+'\n')
    (args.workspace/'burton-candidates.ndjson').write_text(''.join(json.dumps(v,ensure_ascii=False)+'\n' for v in variants))
    print(json.dumps(result,indent=2))

if __name__ == '__main__':
    main()
