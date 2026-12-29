"""Reconcile stored Planeta campaign offers against exact launch witnesses."""
import argparse
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit


def route(url):
    p = urlsplit(url)
    if p.hostname not in ('www.planeta.ru', 'planeta.ru'):
        return None
    parts = p.path.strip('/').casefold().split('/')
    return parts[1] if len(parts) == 2 and parts[0] == 'campaigns' else None


def title_key(title):
    title = unicodedata.normalize('NFKC', title).casefold().replace('ё','е')
    return ' '.join(re.findall(r'\w+', title))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('repository', type=Path)
    cli.add_argument('output', type=Path)
    cli.add_argument('--flat-downloads', action='store_true')
    args = cli.parse_args()
    root, dest = args.repository, args.output
    config = json.loads((dest/'planeta-inputs.json').read_text())
    findings = json.loads((dest/'planeta-verdicts.json').read_text())
    fingerprints = {}

    def read(path):
        file = root / (path.replace('/', '__') if args.flat_downloads else path)
        content = file.read_bytes()
        fingerprints[path] = sha256(content).hexdigest()
        return gzip.decompress(content).decode() if file.suffix == '.gz' else content.decode()

    def lines(path):
        return [json.loads(l) for l in read(path).splitlines() if l.strip()]

    queue = json.loads(read(config['queue_ref']))
    assert len(queue) == config['expected_remaining']
    cache = {p:lines(p) for p in {loc['path'] for _, a, b, _ in queue for loc in (a,b)}}
    titles, prior_keys, tracker = defaultdict(set), set(), defaultdict(set)
    for path in config['prior_refs']:
        if path.endswith('.tsv.gz'):
            prior_keys.update(x.split('\t',1)[0].casefold() for x in read(path).splitlines() if x)
            continue
        for row in lines(path):
            if row.get('platform') != 'Planeta.ru':
                continue
            key = route(row['canonical_url'])
            prior_keys.add(key)
            prior_keys.add(str(row['native_id']).casefold())
            if row.get('title'):
                titles[title_key(row['title'])].add(key)
            if row.get('tracker_id'):
                tracker[row['tracker_id']].add(key)
    for rows in cache.values():
        for row in rows:
            key = route(row['canonical_url']) if row.get('canonical_url') else None
            if key and row.get('platform') == 'Planeta.ru' and row.get('title'):
                titles[title_key(row['title'])].add(key)
                if row.get('tracker_id'):
                    tracker[row['tracker_id']].add(key)
    decisions, deferred = [], []
    for key, a, b, status in queue:
        if key not in findings:
            continue
        original = cache[a['path']][a['row']-1]
        witness = cache[b['path']][b['row']-1]
        assert key == route(original['canonical_url']) == route(witness['canonical_url'])
        assert key == str(witness['native_id']).casefold()
        assert original['archive_url'] == witness['archive_url'] and original['archive_capture'] == witness['archive_capture']
        if key in prior_keys or key in config['related_launch_holds'] or titles[title_key(original['title'])] != {key} or tracker[original['tracker_id']] != {key}:
            deferred.append([key,'prior_or_alias_hold']); continue
        assert original['http_status'] == 200 and original['status'] == 'card_with_original_campaign_link'
        assert original['archive_capture'][:8] <= '20190607'
        assert original['source_sha256'] and original['title'] and original['pitch']
        assert witness['launch_window_only'] and witness['evidence_basis'] == 'observed_contribution_on_exact_tracker_campaign_card'
        digits = re.sub(r'[^0-9]', '', str(witness['positive_amount']))
        assert digits and int(digits) > 0
        decisions.append(dict(platform='Planeta.ru', native_id=key, native_key_type='canonical_platform_route', title=original['title'],
              canonical_url=original['canonical_url'], verdict='excluded', rule='exact_tracked_original_offer_with_observed_contribution',
              verified_launch_no_later_than=original['archive_capture'][:8], tracker_original_pitch=original['pitch'],
              tracker_id=original['tracker_id'], archive_url=original['archive_url'], source_sha256=original['source_sha256'],
              scope_evidence=findings[key], original_scope_ref=a, launch_witness_ref=b))
    accepted = {d['native_id'] for d in decisions}
    assert len(accepted) == len(decisions) and len(accepted)+len(deferred) == len(findings)
    next_queue = [r for r in queue if r[0] not in accepted]
    audit = dict(queue_before=len(queue), new_reviewed=len(accepted), remaining=len(next_queue),
                 new_population_entries=0, deferred=Counter(x[1] for x in deferred), source_fingerprints=fingerprints)
    (dest/'planeta-decisions.ndjson').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in decisions))
    for name,value in [('planeta-audit.json',audit),('planeta-deferred.json',deferred),('planeta-remaining.json',next_queue)]:
        (dest/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
    print({k:v for k,v in audit.items() if k!='source_fingerprints'})


if __name__ == '__main__':
    main()

