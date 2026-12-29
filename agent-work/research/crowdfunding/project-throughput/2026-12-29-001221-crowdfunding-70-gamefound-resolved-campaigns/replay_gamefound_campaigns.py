"""Rebuild the previous Gamefound credit guard and apply documented scope judgments."""
import argparse
from collections import Counter
from datetime import datetime
import gzip
from hashlib import file_digest
import json
from pathlib import Path
from urllib.parse import urlsplit


def route(url):
    return urlsplit(url).path.lower().rstrip('/').partition('/projects/')[2]


def read_rows(path, layout):
    open_file = gzip.open if path.suffix == '.gz' else open
    with open_file(path, 'rt', encoding='utf-8') as stream:
        if layout == 'lines':
            return [json.loads(line) for line in stream if line.strip()]
        return json.load(stream)


def replay(read, config, judgments):
    credits, credited_routes, evidence = set(), set(), []
    for source in config['credit_sources']:
        rows = read(source['ref'], source['layout'])
        kind = source.get('kind')
        if kind == 'legacy':
            rows = [{'native_id': native} for native in rows['Gamefound']]
        elif kind == 'first_original':
            rows = [{'native_id': rows['first_campaign']['project_id']}]
        first = len(credits)
        named = set()
        for row in rows:
            if str(row.get('verdict', row.get('status', ''))).startswith('U:'):
                continue
            native = int(row['native_id'] if 'native_id' in row else row['project']['projectID'])
            named.add(native)
            if url := row.get('canonical_url') or row.get('native_route') or row.get('ref'):
                if key := route(url):
                    credited_routes.add(key)
        credits.update(named)
        evidence.append({'source': source['ref'], 'native_ids': len(named), 'net_new_prior_ids': len(credits) - first})
    assert len(credits) == config['prior_reviewed'], len(credits)
    archived_rows = read(config['archived_holds_ref'], 'json')
    by_id = {}
    route_to_ids = {}
    for row in archived_rows:
        project = row.get('project', {})
        if native := project.get('projectID'):
            by_id.setdefault(native, []).append(row)
            route_to_ids.setdefault(route(row['native_route']), set()).add(native)
    decisions, already_credited = [], []
    for native, judgment in sorted(judgments.items(), key=lambda item: int(item[0])):
        native = int(native)
        if native in credits:
            already_credited.append(native)
            continue
        matches = by_id[native]
        assert len(matches) == 1
        row, = matches
        project = row['project']
        start = datetime.fromisoformat(project['campaignStart'])
        capture = datetime.strptime(row['capture']['timestamp'], '%Y%m%d%H%M%S').replace(tzinfo=start.tzinfo)
        assert capture >= start
        assert config['scope_start'] <= project['campaignStart'] < config['scope_end_exclusive']
        assert project['originalType'] == 1 and project['phase'] in (20, 36, 38, 40, 50)
        assert row['status'] in {'U:possible_regional_rpg_or_mixed_product', 'U:unestablished_affirmative_campaign_type'}
        key = route(row['native_route'])
        assert key and key == route(row['verified_first_party_route'])
        assert key not in credited_routes and route_to_ids[key] == {native}, key
        assert len(row['source_sha256']) == 64
        assert judgment['sources'] and judgment['evidence']
        decisions.append({
            'platform': 'Gamefound', 'native_id': native, 'launch_utc': project['campaignStart'],
            'title': project['name'], 'canonical_url': 'https://gamefound.com/en' + row['verified_first_party_route'],
            'status': 'excluded_confirmed_nonregional_scope', 'verdict': 'excluded', 'rule': judgment['rule'],
            'first_party_evidence': judgment['sources'], 'scope_evidence': judgment['evidence'],
            'prior_status': row['status'], 'source_sha256': row['source_sha256'], 'capture': row['capture'],
            'archive_ref': config['archived_holds_ref'], 'population_ref': config['population_ref'],
        })
    eligible = {x['project']['projectID'] for x in archived_rows if x['status'] in {
        'U:possible_regional_rpg_or_mixed_product', 'U:unestablished_affirmative_campaign_type'}
        and x.get('project', {}).get('campaignStart')}
    cursor = sorted(eligible - credits - {x['native_id'] for x in decisions})
    audit = {'initial_credit_union': len(credits), 'credit_inputs': evidence,
             'archive_rows': len(archived_rows), 'already_credited_judgments': already_credited, 'next_exact_native_ids': len(cursor),
             'new_reviewed': len(decisions), 'by_utc_launch_year': Counter(x['launch_utc'][:4] for x in decisions),
             'new_population_entries': 0, 'native_ids': [x['native_id'] for x in decisions]}
    return decisions, audit, cursor


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repository', type=Path)
    parser.add_argument('stage_dir', type=Path)
    parser.add_argument('--flat-downloads', action='store_true', help='Read connector copies named with path separators replaced by __')
    args = parser.parse_args()
    stage = args.stage_dir
    config = json.loads((stage / 'gamefound-replay-manifest.json').read_text())
    judgments = json.loads((stage / 'gamefound-judgments.json').read_text())

    def read(ref, layout):
        path = args.repository / (ref.replace('/', '__') if args.flat_downloads else ref)
        if ref == config['archived_holds_ref']:
            with path.open('rb') as stream:
                assert file_digest(stream, 'sha256').hexdigest() == config['archived_holds_sha256']
        return read_rows(path, layout)

    decisions, audit, cursor = replay(read, config, judgments)
    (stage / 'gamefound-decisions-0.ndjson').write_text(''.join(json.dumps(x, ensure_ascii=False) + '\n' for x in decisions))
    (stage / 'gamefound-identity-audit.json').write_text(json.dumps(audit, indent=2) + '\n')
    (stage / 'gamefound-next-native-ids.json').write_text(json.dumps(cursor) + '\n')
    print(json.dumps(audit))


if __name__ == '__main__':
    main()
