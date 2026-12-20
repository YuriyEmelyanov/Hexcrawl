"""List distinct original-looking routes in the public Tabletop Analytics Gamefound archive."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen
import json

from lxml import html

root = Path(__file__).parent
staging = root / 'gamefound'


def route(url):
    p = urlparse(url)
    if p.hostname not in {'gamefound.com', 'www.gamefound.com'}:
        return None
    parts = p.path.strip('/').split('/')
    if parts and parts[0] in {'en', 'fr', 'cs', 'pl', 'de'}:
        parts = parts[1:]
    if len(parts) != 3 or parts[0] != 'projects':
        return None
    return '/' + '/'.join(parts).lower()


def archive(year):
    saved = root.parent / 'gfarchive' / f'tta-control-platformfilter_2-yearfilter_{year}.html'
    source = f'https://www.tabletopanalytics.com/populararchive/?platformfilter=2&yearfilter={year}'
    seen_sources = set()
    routes = {}
    failures = []
    same = []
    while source and source not in seen_sources:
        seen_sources.add(source)
        try:
            if len(seen_sources) == 1 and saved.is_file():
                raw = saved.read_bytes()
            else:
                with urlopen(source, timeout=14) as response:
                    raw = response.read(500000)
        except Exception as e:
            failures.append({'source': source, 'error': str(e)})
            break
        page = html.fromstring(raw)
        links = {a for link in page.xpath('//a/@href') if (a := route(link))}
        new = links - routes.keys()
        if not new:
            same.append(source)
            break
        routes.update({native: source for native in new})
        print(year, len(seen_sources), len(routes), flush=True)
        nexts = page.xpath('//li[not(contains(@class,"disabled"))]/a[normalize-space(.)="Next"]/@href')
        source = nexts[0] if nexts else None
    return {'routes': routes, 'pages': sorted(seen_sources), 'failure': failures, 'repeat_or_empty': same}


with ThreadPoolExecutor(max_workers=3) as executor:
    years = (2024, 2025, 2026)
    result = dict(zip(years, executor.map(archive, years)))
(staging / 'tta-routes.json').write_text(json.dumps(result, indent=2))
