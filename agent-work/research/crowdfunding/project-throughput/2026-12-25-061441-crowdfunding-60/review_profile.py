"""Review confirmed IDs using additional campaign profiles and author offers."""
import gzip
import json
import re
import sys
from collections import Counter, defaultdict
from hashlib import sha256

from review_stock import HOLD, canon, classify, digits, history, read_sources, root, utc

WEB_ARCHIVES = {
    'web-2019-06-13.json.gz': '5993712f862001bbd49699425fa3bcb970d6dee1f7e1cf135db7f5f0602224e9',
    'web-2022-06-09.json.gz': '35ac6fd880eb370ada3a08f8de75e886b606d3c95ec38b3dc07e08691ffc69d3',
}
RULES = {
    'film-production': ('film & video', r'\b(?:film|feature|documentary|episode|series|animation|short)\b.{0,34}\b(?:directed|produced|written|filmed|shot|starring|post.production|cinematograph\w*|film festivals?|production costs|film crew)\b|\b(?:finish|fund|make|shoot|direct|edit|produce|filming|shooting|premiere)\b.{0,32}\b(?:this|my|our|the|independent|upcoming|next)\b.{0,20}\b(?:film|documentary|animation|movie|short)\b|\b(?:短編映画|映画製作|アニメ映画|纪录片|短片拍摄|filma-?r?\s+un\s+corto)\b'),
    'music-production': ('music', r'\b(?:studio|recording|tour|release|concert|songwriting|mixing|mastering|pressing)\b.{0,45}\b(?:music|songs|musicians|albums?|tracks|composer|band|jazz|piano|guitar|orchestra|choir|vinyl)\b|\b(?:music|songs|musicians|albums?|tracks|composer|band|jazz|piano|guitar|orchestra|choir|vinyl)\b.{0,45}\b(?:studio|recording|release|concert|tour|perform\w*|mixed|mastered|pressed)\b|(?:原创音乐|音乐专辑|ミュージックビデオ|音楽アルバム)'),
    'authored-print-publication': ('publishing,comics', r'\b(?:recipe\s+collection|collection\s+of\s+recipes|poetry\s+chapbook|children.s\s+(?:illustrated\s+)?storybook|literary\s+(?:magazine|journal)|photo\s+essay|book\s+of\s+short\s+stories|illustrated\s+(?:children.s\s+story|biography)|fiction\s+novel|novela\s+(?:gr[aá]fica|hist[oó]rica)|roman\s+(?:graphique|historique)|banda\s+desenhada)\b|\b(?:print|publishing|publish|illustrated|printing|authored|edition|illustrating)\b.{0,28}\b(?:novels?|cookbook|poems|memoir|poetry|picture\s+book|biography|comic\s+book|children.s\s+book)\b'),
    'food-production': ('food', r'\b(?:brewing\s+(?:our|a|the|local|craft)|build\s+(?:a|our|the)\s+(?:bakery|brewery|greenhouse|commercial\s+kitchen)|launch\w*\s+(?:a|our|the)\s+(?:restaurant|caf[eé]|food\s+business|farm)|small.batch\s+(?:chocolate|ice\s+cream|beer|coffee|sauces?|jam|cheese|snacks?)|organic\s+(?:vegetable\s+farm|chocolate|sauce|coffee|tea|bakery)|vegan\s+(?:bakery|ice\s+cream|restaurant|chocolate|cheese)|locally\s+roasted\s+coffee|food\s+trailer|artisan\s+(?:bakery|bread|chocolate|cheese|pasta|coffee))\b'),
    'wearable-or-textile-production': ('fashion,design,crafts', r'\b(?:collection|launch|manufactur\w*|prototype|wardrobe|garment|footwear|fabrics?|recycled|sustainable|custom|customizable|customisable|lightweight|embroidered|made\s+(?:of|from)|sewn)\b.{0,25}\b(?:t.shirts?|sneakers?|sandals?|heirloom\s+quilt|scarves|leggings|dresses|underwear|sportswear|eyewear|sunglasses|wristwatches?|bikinis?|swimwear|jeans|necklaces?|earrings?|bracelets?)\b'),
    'photography-or-exhibition': ('art,photography,crafts', r'\b(?:photograph\w*|paint\w*|sculpt\w*|portrait\w*|mural\w*)\b.{0,24}\b(?:exhibiti\w*|print\s+edition|gallery\s+show|public\s+installation|artist\s+residency|art\s+show)\b|\b(?:exhibit\w*|photo\s+essay|photographic\s+series|gallery\s+show|art\s+fair)\b.{0,35}\b(?:gallery|curat\w*|photograph\w*|paint\w*|sculpt\w*|portrait\w*|mural\w*|darkroom|fine\s+art)\b'),
    'physical-device-production': ('technology,design,photography', r'\b(?:led\s+(?:light|lamp|flashlight|headlamp)|mechanical\s+keyboard|wireless\s+(?:earbuds|headphones|charger|charging\s+station|speaker)|noise.cancell\w*\s+headphones|home\s+security\s+camera|electric\s+(?:bicycle|bike|scooter|skateboard)|3d\s+printer\s+(?:nozzle|filament)|camera\s+(?:strap|tripod|lens|gimbal)|bluetooth\s+(?:speaker|headphones|earbuds)|solar.powered\s+(?:charging|charger|battery|lamp)|sensor\s+for\s+(?:indoor\s+air\s+quality|soil\s+moisture)|beekeeping\s+(?:equipment|hive)|cycling\s+(?:computer|helmet|clothing))\b'),
    'narrative-performance': ('dance,theater', r'\b(?:stage|premiere|festival|choreograph\w*|danc\w*|perform\w*|rehears\w*)\b.{0,35}\b(?:ballet|show|productions?|ensemble|danc\w*|theatre|theater|musical|performance)\b'),
}
RULES = {k: (cats.split(','), re.compile(regex, re.I)) for k, (cats, regex) in RULES.items()}
OTHER_PROTECTED = re.compile(r'(?i)\b(?:roleplay\w*|rpgs|hexagonal|mapmaking|regional\s+map|table\s*top|campaign\s+guide|sourcebooks?|setting\s+guide|game\s+master|master\s+screen|pen\s+and\s+paper|dungeon\s+master|miniatures?|roll\s+tables?|D100|worldbuilding\s+(?:tool|kit)|OSR|adventure\s+game)\b|гекс|настольн')

def feeds():
    for feed, index, row, date, url, category in read_sources():
        yield feed, index, row, date, url, category
    for name in sorted(WEB_ARCHIVES):
        file = root / name
        if not file.exists():
            continue
        with file.open('rb') as binary:
            digest = sha256()
            for chunk in iter(lambda: binary.read(1 << 20), b''):
                digest.update(chunk)
        if digest.hexdigest() != WEB_ARCHIVES[name]:
            print('archive_digest_mismatch', name, file=sys.stderr)
            continue
        with gzip.open(file, 'rt') as stream:
            for index, line in enumerate(stream, 1):
                obj = json.loads(line).get('data')
                if not isinstance(obj, dict):
                    continue
                profile = obj.get('profile') or {}
                obj['profile_project_id'] = profile.get('project_id')
                obj['profile_name'] = profile.get('name')
                obj['profile_blurb'] = profile.get('blurb')
                url = ((obj.get('urls') or {}).get('web') or {}).get('project') or ''
                category = ((obj.get('category') or {}).get('slug') or '').replace('film%20%26%20video','film & video')
                yield name, index, obj, utc(obj.get('launched_at')), url, category

def classify_text(title, text, category, web):
    if len(title) < 3 or len(re.findall(r'[^\W\d_]+',text)) < 6:
        return None
    content = ' '.join((title + ' ' + text).split())
    if web and (match := classify(title, text, category)):
        return match
    for name, (categories, pattern) in RULES.items():
        if category.split('/')[0] in categories and (match := pattern.search(content)):
            return name, match.group()
    return None

def main():
    observed, denied, historical_routes = history()
    for path in root.glob('kickstarter-*.ndjson'):
        denied.update(json.loads(line)[0] for line in path.open())
    dated, routes, protected = defaultdict(set), defaultdict(set), set()
    leads, evidence = {}, {}
    samples = defaultdict(list)
    for feed, index, row, date, url, category in feeds():
        key = digits(row.get('id'))
        route = canon(url)
        if key and route:
            routes[route].add(key)
        if not key or key not in observed or key in denied or not date or date >= '2026-12-04':
            continue
        dated[key].add(date[:10])
        if len(observed[key]) != 1 or int(date[:4]) not in observed[key]:
            continue
        if feed != 'wood' and route:
            leads.setdefault(key, (date, url, feed, index))
        title, pitch = (row.get('name') or '').strip(), (row.get('blurb') or '').strip()
        profile_name, profile = (row.get('profile_name') or '').strip(), (row.get('profile_blurb') or '').strip()
        if digits(row.get('profile_project_id')) != key or not profile_name or not profile:
            profile = ''
        if HOLD.search(title+' '+pitch+' '+profile) or OTHER_PROTECTED.search(title+' '+pitch+' '+profile):
            protected.add(key)
            continue
        if key in evidence:
            continue
        for field, text in [('blurb', pitch), ('profile_blurb', profile)]:
            if match := classify_text(title, text, category, feed in WEB_ARCHIVES):
                evidence[key] = (feed,index,date,title,category,match[0]+'@'+field,match[1][:95])
                samples[key] = [pitch, profile]
                break

    results = []
    audit = defaultdict(list)
    for key, match in evidence.items():
        if key in protected or len(dated[key]) != 1 or key not in leads:
            continue
        date, url, identity_feed, identity_index = leads[key]
        route = canon(url)
        if (routes[route] | historical_routes.get(route,set())) != {key}:
            continue
        feed,index,_,title,category,rule,phrase = match
        results.append([key,date,feed,index,url,match[2][:10],title,category,rule,phrase,identity_feed,identity_index])
        audit[rule].append([sha256(str(key).encode()).hexdigest()[:10],key,title,phrase,*samples[key]])
    with (root / 'profile-offers.ndjson').open('w', encoding='utf-8') as stream:
        for row in sorted(results, key=lambda value: (value[1][:4], value[0])):
            stream.write(json.dumps(row, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(Counter(r[8] for r in results),len(results),flush=True)
    (root / 'profile-offers-audit.json').write_text(json.dumps({k:sorted(v)[:14] for k,v in audit.items()}, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()
