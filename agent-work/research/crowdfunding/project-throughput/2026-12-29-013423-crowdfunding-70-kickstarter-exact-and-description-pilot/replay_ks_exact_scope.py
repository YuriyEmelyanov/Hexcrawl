"""Apply explicit Kickstarter offer scope decisions to the checked uncredited queue."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit


def route(url):
    return urlsplit(url).path.lower().rstrip('/').partition('/projects/')[2]


def title_key(value):
    value = unicodedata.normalize('NFKC', value).casefold()
    value = re.sub(r'\b(?:relaunch\w*|cancelled|canceled|suspended)\b', '', value)
    return ' '.join(re.findall(r'\w+', value))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('repository', type=Path)
    cli.add_argument('out', type=Path)
    cli.add_argument('--flat-downloads', action='store_true')
    cli.add_argument('--additional-guard', type=Path)
    args = cli.parse_args()
    dest = args.out
    config = json.loads((dest/'ks-queue-manifest.json').read_text())
    source_hashes = {}

    def read(path):
        file = args.repository / (path.replace('/', '__') if args.flat_downloads else path)
        content = file.read_bytes()
        source_hashes[path] = sha256(content).hexdigest()
        return gzip.decompress(content).decode() if file.suffix == '.gz' else content.decode()

    queue = json.loads(read(config['queue_ref']))
    assert len(queue) == config['expected_queue']
    assert source_hashes[config['queue_ref']] == config['queue_expected_sha256']
    cursors = {row[0]:row[1:] for row in queue}
    assert len(cursors) == len(queue)
    cached = {p:[json.loads(s) for s in read(p).splitlines() if s.strip()] for _, p, _, _ in queue}
    dates, routes, titles = defaultdict(set), defaultdict(set), defaultdict(set)
    for items in cached.values():
        for row in items:
            ident = int(row['native_id'])
            canonical = route(row['canonical_url'])
            routes[canonical].add(ident)
            if row.get('title'):
                titles[title_key(row['title'])].add(ident)
            if row.get('launch_utc'):
                dates[ident].add(datetime.fromisoformat(row['launch_utc']))
    excluded = set(json.loads(args.additional_guard.read_text())) if args.additional_guard else set()
    if args.additional_guard:
        assert sha256(args.additional_guard.read_bytes()).hexdigest() == config['additional_local_guard_sha256']
    explicit = {}
    for line in (dest/'ks-verdicts.tsv').read_text().splitlines():
        num, text = line.split('\t',1)
        ident = int(num)
        assert ident not in explicit and text.strip()
        explicit[ident] = {'scope_evidence':text}
    checked = json.loads((dest/'ks-publisher-verdicts.json').read_text())
    for num, evidence in checked.items():
        ident = int(num)
        assert ident not in explicit and evidence['first_party_sources']
        explicit[ident] = evidence
    pending, verdicts = [], []
    for ident, evidence in sorted(explicit.items()):
        ref, line, status = cursors[ident]
        row = cached[ref][line-1]
        assert int(row['native_id']) == ident
        canonical = route(row['canonical_url'])
        if ident in excluded or status != 'no_new_verified_verdict':
            pending.append([ident,'credited_or_preexisting_identity_hold'])
            continue
        if (not canonical or routes[canonical] != {ident} or
            titles[title_key(row['title'])] != {ident} or len(dates[ident]) != 1 or
            re.search(r'\b(?:relaunch\w*|reboot|second campaign)\b', row['title']+' '+row['pitch'], re.I)):
            pending.append([ident,'possible_archive_or_relaunch_alias'])
            continue
        assert '2010-01-01' <= row['launch_utc'][:10] < '2026-12-04'
        assert row['title'] and row['pitch'] and (row.get('source_capture') or row.get('archive_url'))
        verdict = evidence.get('scope_verdict', 'excluded')
        assert verdict in ('included', 'excluded')
        if verdict == 'included':
            assert evidence['first_party_sources'] and evidence['rating_evidence']['scenario_fit']
            rule = 'linked_published_adventure_with_confirmed_regional_hex_use'
        else:
            rule = 'exact_campaign_offer_confirmed_nonregional_scope'
        verdicts.append(dict(platform='Kickstarter', native_id=ident, canonical_url=row['canonical_url'],
              title=row['title'], archived_creator_summary=row['pitch'], launch_utc=row['launch_utc'],
              verdict=verdict, rule=rule,
              archive_ref={'path':ref,'line':line,'sha256':source_hashes[ref]},
              publisher_locator={k:row[k] for k in ('source_capture','source_url','source_line','source_row_in_line','archive_url','source_sha256','state') if k in row}, **evidence))
    assert len(verdicts) + len(pending) == len(explicit)
    accepted = {x['native_id'] for x in verdicts}
    next_queue = [r for r in queue if r[0] not in accepted]
    audit = dict(queue_before=len(queue), new_reviewed=len(verdicts), queue_after=len(next_queue),
                 new_population_entries=0, matched_sources=source_hashes, additional_guard_present=bool(args.additional_guard),
                 rejected=Counter(p[1] for p in pending), by_verdict=Counter(x['verdict'] for x in verdicts), by_year=Counter(x['launch_utc'][:4] for x in verdicts))
    (dest/'ks-decisions.ndjson').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in verdicts))
    for key, value in [('ks-exact-cursor.json',next_queue),('ks-holds.json',pending),('ks-replay-audit.json',audit)]:
        (dest/key).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
    print({k:v for k,v in audit.items() if k!='matched_sources'})


if __name__ == '__main__':
    main()
