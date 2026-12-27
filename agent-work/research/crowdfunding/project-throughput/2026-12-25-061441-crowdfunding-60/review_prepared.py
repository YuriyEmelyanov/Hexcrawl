"""Cross-check individually read creator offers from the saved 250-row queue."""
import json
from collections import Counter, defaultdict
from pathlib import Path
from review_stock import HOLD, canon, digits, history, read_sources, root

REVIEW = {
    'in-person venue, workshop or community programme': [0,2,6,8,21,22,23,25,26,30,42,49,54,60,62,75,79,87,88,89,92,93,96,189,202,209],
    'physical merchandise, decoration or device': [1,28,32,39,44,53,63,74,90,106,107,116,124,128,135,151,152,159,163,168,175,176,193,194,195,197,200,203,207,211,215,224,226,232,236],
    'visual art or photography': [4,13,17,36,40,46,98,105,139,140,150,167,172,174],
    'fiction, memoir or non-game publication': [9,16,24,29,35,37,43,66,67,76,78,104,114,134,169,183,201,222,233],
    'film, recorded video or live performing arts': [59,86,94,100,102,109,110,112,118,121,126,131,136,137,138,141,146,148,153,155,157,158,162,165,170,171,178,180,182,186,188,190,191,192,196,205,214,216,218,223,225,227,228,229,231,234,237,240,241,242,245,247,248,249],
    'unrelated business, research or community service': [20,31,45,64,73,82,83,84,91,125,147,198,210,221],
    'standalone video game or unrelated software': [77,99,103,111,120,143,144,149,173,177,185,206,219],
}

def main():
    queue = json.loads((root / 'early-queue.json').read_text())
    observed, denied, historical_routes = history()
    for path in root.glob('kickstarter-*.ndjson'):
        denied.update(json.loads(line)[0] for line in path.open())
    denied.update(json.loads(line)[0] for line in (root/'profile-offers.ndjson').open())
    dispositions = {i: reason for reason, indexes in REVIEW.items() for i in indexes}
    selected = {queue[i]['native_id']: (i,reason) for i,reason in dispositions.items()}
    protected = set()
    routes, sightings = defaultdict(set), defaultdict(list)
    for feed, index, row, date, url, category in read_sources():
        key = digits(row.get('id'))
        route = canon(url)
        if key and route:
            routes[route].add(key)
        if key not in selected or not date or date >= '2026-12-04':
            continue
        if HOLD.search((row.get('name') or '')+' '+(row.get('blurb') or '')):
            protected.add(key)
        if feed != 'wood' and route:
            sightings[key].append((date, url, feed, index))
    count=Counter()
    out = root/'prepared-offers.ndjson'
    with out.open('w') as stream:
        for i, r in enumerate(queue):
            key = r['native_id']
            if key in denied:
                count['historical_or_current_duplicate'] += 1
                continue
            if i not in dispositions:
                count['unselected'] += 1
                continue
            if key not in observed or key in protected:
                count['unconfirmed_population_or_protected'] += 1
                continue
            date_hint = r.get('launch_utc') or r.get('launch_date_as_reported')
            route = canon(r['canonical_url'])
            matches = [z for z in sightings[key] if canon(z[1]) == route]
            if (not date_hint or len({z[0][:10] for z in sightings[key]}) != 1
                or len(observed[key]) != 1 or not matches
                or (routes[route] | historical_routes.get(route,set())) != {key}):
                count['unconfirmed_identity_or_date'] += 1
                continue
            date, url, feed, index = matches[0]
            if date[:10] != date_hint[:10] or int(date[:4]) not in observed[key]:
                count['unconfirmed_identity_or_date'] += 1
                continue
            stream.write(json.dumps([key,date,'prepared-portfolio',i+1,url,date_hint[:10],
                r['title'],r.get('source_category',''),dispositions[i],r['pitch'][:150],feed,index],
                ensure_ascii=False,separators=(',',':'))+'\n')
            count['new_decision'] += 1
    print(json.dumps(count))

if __name__ == '__main__':
    main()
