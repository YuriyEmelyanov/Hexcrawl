"""Join named Ulule launch holds to archived publisher rows and apply checked verdicts."""
import argparse
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import parse_qs, urlsplit


def label(value):
    value = unicodedata.normalize('NFC', value).replace('’', "'").replace('‘', "'")
    return ' '.join(value.split())


def route(url):
    obj = urlsplit(url)
    host = (obj.hostname or '').lower()
    if host in {'ulule.com', 'www.ulule.com', 'fr.ulule.com', 'en.ulule.com', 'es.ulule.com', 'de.ulule.com'}:
        host = 'ulule.com'
    return host + obj.path.rstrip('/').casefold()


def title_key(value):
    normalized = label(value).casefold()
    normalized = re.sub(r'\b(?:relaunch\w*|relance\w*|annul\w*|cancel\w*)\b', '', normalized)
    return ' '.join(re.findall(r'\w+', normalized))


def list_lines(data):
    return [json.loads(line) for line in data.splitlines() if line.strip()]


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('repository', type=Path)
    cli.add_argument('output', type=Path)
    cli.add_argument('--flat-downloads', action='store_true')
    args = cli.parse_args()
    output = args.output
    config = json.loads((output / 'ulule-inputs.json').read_text())
    manual = json.loads((output / 'ulule-manual-verdicts.json').read_text())
    archive_fingerprints = {}

    def load(ref):
        path = args.repository / (ref.replace('/', '__') if args.flat_downloads else ref)
        content = path.read_bytes()
        archive_fingerprints[ref] = sha256(content).hexdigest()
        return gzip.decompress(content).decode() if ref.endswith('.gz') else content.decode()

    credited = set()
    both_route = defaultdict(set)
    both_title = defaultdict(set)
    for path in config['historical_refs']:
        for row in list_lines(load(path)):
            if row.get('platform') == 'Ulule':
                identifier = int(row['native_id'])
                credited.add(identifier)
                both_route[route(row['canonical_url'])].add(identifier)
                both_title[title_key(row['title'])].add(identifier)
    assert len(credited) == config['expected_prior']
    holds = list_lines(load(config['hold_ref']))
    held_by_id = defaultdict(list)
    for line, row in enumerate(holds, start=1):
        identifier = int(row['native_id'])
        held_by_id[identifier].append((line, row))
        both_route[route(row['canonical_url'])].add(identifier)
        both_title[title_key(row['title'])].add(identifier)
    assert len(set(held_by_id) - credited) == config['expected_hold']
    archive_data = {}
    exclusions, deferred = [], []
    for ident, evidence in sorted(manual.items(), key=lambda pair: int(pair[0])):
        identifier = int(ident)
        if identifier in credited or len(held_by_id[identifier]) != 1:
            deferred.append([identifier, 'credited_or_nonunique'])
            continue
        line, row = held_by_id[identifier][0]
        key = route(row['canonical_url'])
        if row['reason'] != 'no_verified_single_deliverable_and_cost' and not isinstance(evidence, dict):
            deferred.append([identifier, 'scope_conflict_from_previous_pass'])
            continue
        if len(both_route[key]) != 1 or len(both_title[title_key(row['title'])]) != 1:
            deferred.append([identifier, 'possible_alias'])
            continue
        archive = row['archive']
        if archive not in archive_data:
            try:
                archive_data[archive] = json.loads(load(archive))
            except FileNotFoundError:
                archive_data[archive] = None
        pages = archive_data[archive]
        if pages is None:
            deferred.append([identifier, 'publisher_archive_not_materialized', archive])
            continue
        matched = []
        for page_no, page in enumerate(pages, start=1):
            source_url = page.get('source_url')
            offset = int(parse_qs(urlsplit(source_url).query)['offset'][0]) if source_url else page.get('meta', {}).get('offset')
            if offset != row['offset']:
                continue
            for row_no, native in enumerate(page['projects'], start=1):
                if (native['id'] == identifier and native['finished'] and
                    native['date_start'] == row['launch_utc'] and route(native['absolute_url']) == key and
                    label(native.get('name_fr', native.get('title', ''))) == label(row['title']) and
                    label(native.get('subtitle_fr', native.get('subtitle', ''))) == label(row['pitch'])):
                    matched.append((page_no, row_no, native['status'], source_url))
        if len(matched) != 1:
            deferred.append([identifier, 'publisher_row_not_unique_or_text_mismatch'])
            continue
        assert '2010-01-01' <= row['launch_utc'][:10] < '2026-12-04'
        page, source_row, state, source_url = matched[0]
        scope = evidence if isinstance(evidence, dict) else {'scope_evidence': evidence}
        exclusions.append(dict(platform='Ulule', native_id=identifier, title=row['title'],
              canonical_url=row['canonical_url'], verdict='excluded',
              rule='verified_original_offer_with_concrete_nonregional_deliverable',
              launch_utc=row['launch_utc'], outcome=state, archived_creator_summary=row['pitch'],
              archive=archive, archive_page=page, archive_row=source_row, archive_offset=row['offset'],
              archive_sha256=archive_fingerprints[archive], archive_source_url=source_url,
              source_hold={'path': config['hold_ref'], 'line': line}, **scope))
    accepted = {x['native_id'] for x in exclusions}
    assert len(accepted) == len(exclusions) and not accepted.intersection(credited)
    assert len(exclusions) + len(deferred) == len(manual)
    remaining = set(held_by_id) - credited - accepted
    audit = dict(previous_credited=len(credited), input_held=len(holds), uncredited_before=config['expected_hold'],
                 new_reviewed=len(accepted), remaining=len(remaining), manual_rule_rows=len(manual),
                 existing_population_delta=0, deferred_reasons=Counter(row[1] for row in deferred),
                 by_year=Counter(x['launch_utc'][:4] for x in exclusions), archive_refs=archive_fingerprints)
    (output / 'ulule-decisions.ndjson').write_text(''.join(json.dumps(x, ensure_ascii=False) + '\n' for x in exclusions))
    for name, value in [('ulule-scope-audit.json', audit), ('ulule-deferred.json', deferred), ('ulule-next-ids.json', sorted(remaining))]:
        (output / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    print({k:v for k,v in audit.items() if k != 'archive_refs'})


if __name__ == '__main__':
    main()
