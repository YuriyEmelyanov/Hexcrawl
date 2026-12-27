"""Revisit only undecided Kickstarter campaigns using archived creator stories."""
import gzip
import json
import re
import sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from urllib.request import Request, urlopen

from lxml import html
from review_stock import HOLD, classify, canon, digits, history, read_sources, root

hosts = 'https://data.commoncrawl.org/'
story_xpath = ('//*[@id="story" or @id="project-description"]'
               '|//*[contains(concat(" ", normalize-space(@class), " "), " full-description ")'
               ' or contains(concat(" ", normalize-space(@class), " "), " project-description ")]')
counter = Counter()

def fetch(job):
    key, date, canonical, title, blurb, category, locator, queue, position = job
    offset = int(locator['offset'])
    length = int(locator['length'])
    last = offset + length - 1
    request = Request(hosts + locator['filename'], headers={
        'Range': f'bytes={offset}-{last}', 'Accept-Encoding': 'identity'})
    row = {'native_id': key, 'launch_utc': date, 'canonical_source_url': canonical,
           'queue': queue, 'queue_position': position, 'capture': locator}
    try:
        with urlopen(request, timeout=9) as response:
            if response.status != 206 or not response.headers.get('Content-Range', '').startswith(f'bytes {offset}-{last}/'):
                raise ValueError(f'wrong response range: {response.status}')
            member = response.read(length + 1)
        if len(member) != length:
            raise ValueError(f'wrong member length: {len(member)}')
        record = gzip.decompress(member)
        warc_header, http_header, entity = record.split(b'\r\n\r\n', 2)
        if not http_header.splitlines()[0].split()[1] == b'200':
            raise ValueError('archived HTTP status differs from 200')
        if entity.startswith(b'\x1f\x8b'):
            entity = gzip.decompress(entity)
        page = html.fromstring(entity)
        reported = page.xpath("string(//link[@rel='canonical']/@href)") or page.xpath("string(//meta[@property='og:url']/@content)")
        if not canon(reported) or canon(reported) not in {canon(canonical), canon(locator['url'])}:
            return dict(row, status='unconfirmed_canonical_route')
        story_nodes = page.xpath(story_xpath)
        story = ' '.join(' '.join(t.strip() for node in story_nodes for t in node.xpath(
            './/text()[not(ancestor::style) and not(ancestor::script)]')).split())
        if len(story) < 180:
            return dict(row, status='insufficient_creator_story')
        if HOLD.search(' '.join([title, blurb, story])):
            return dict(row, status='possible_game_or_mixed_scope')
        # A match confined to the story opening is more likely to describe
        # the offer than one in the credits, stretch goals or other projects.
        match = classify(title, story[:950], category)
        if match is None:
            return dict(row, status='insufficient_affirmative_campaign_type')
        return dict(row, status='excluded_explicit_non_target_offer', title=title, category=category,
                    rule=match[0], matched_offer_phrase=match[1][:95],
                    member_sha256=sha256(member).hexdigest(),
                    story_locator='creator description, first 950 normalized characters')
    except (OSError, ValueError, IndexError, html.etree.Error) as error:
        return dict(row, status='source_request_failed', observed_error=str(error))

def prepare():
    _, denied, historical_routes = history()
    for path in root.glob('kickstarter-*.ndjson'):
        denied.update(json.loads(line)[0] for line in path.open())
    by_id = {}
    for queue in ('recent-plan.gz','extra-plan.gz'):
        data = json.load(gzip.open(root / queue))
        for position, (key, year, route, locator) in enumerate(data['jobs'], 1):
            if key not in denied:
                by_id.setdefault(key, []).append((queue, position, year, route, locator))
    sightings = defaultdict(list)
    routes = defaultdict(set)
    protected = set()
    for feed, index, row, date, url, category in read_sources():
        key = digits(row.get('id'))
        route = canon(url)
        if key and route:
            routes[route].add(key)
        if key not in by_id:
            continue
        title, blurb = row.get('name') or '', row.get('blurb') or ''
        if HOLD.search(title + ' ' + blurb):
            protected.add(key)
        if feed != 'wood' and date and date < '2026-12-04' and route and title:
            sightings[key].append((date, url, title, blurb, category))
    jobs = []
    for key, candidates in by_id.items():
        seen = sightings[key]
        if len({s[0][:10] for s in seen}) != 1 or key in protected:
            continue
        for queue, position, year, route, locator in candidates:
            matched = [s for s in seen if canon(s[1]) == route and int(s[0][:4]) == year]
            if matched and (routes[route] | historical_routes.get(route,set())) == {key}:
                jobs.append([key, *matched[0], locator, queue, position])
                break
    with (root / 'warc-jobs.ndjson').open('w') as stream:
        for job in jobs:
            stream.write(json.dumps(job, ensure_ascii=False) + '\n')
    print('eligible', len(jobs), 'unresolved indexed', len(by_id), flush=True)

if __name__ == '__main__':
    if sys.argv[1] == 'prepare':
        prepare()
    else:
        start, stop = map(int, sys.argv[1:])
        jobs = [json.loads(line) for line in (root / 'warc-jobs.ndjson').open()][start:stop]
        target = root / f'warc-{start}-{stop}.ndjson'
        with target.open('w') as stream, ThreadPoolExecutor(max_workers=24) as pool:
            for outcome in pool.map(fetch, jobs):
                counter[outcome['status']] += 1
                stream.write(json.dumps(outcome, ensure_ascii=False, separators=(',', ':')) + '\n')
                stream.flush()
                if sum(counter.values()) % 50 == 0:
                    print(counter, flush=True)
        print(counter, flush=True)
