"""Screen archived Reddit comment batches against a canonical catalogue projection."""

import hashlib
import json
import os
import pathlib
import re
import sys
import urllib.parse

if len(sys.argv) not in (2, 3):
    raise SystemExit("Usage: screen_archive.py ARCHIVE_DIRECTORY [CATALOGUE_JSON]")
catalogue_path = sys.argv[2] if len(sys.argv) == 3 else os.getenv("HX_RESEARCH_CATALOGUE")
if not catalogue_path:
    raise SystemExit("Pass CATALOGUE_JSON or set HX_RESEARCH_CATALOGUE.")
catalogue = json.loads(pathlib.Path(catalogue_path).read_text())
if isinstance(catalogue, list):
    registry = catalogue
else:
    registry = [
        {
            "id": entry["id"],
            "name": entry["name"],
            "aliases": entry.get("aliases", []),
            "urls": [entry.get("url"), *entry.get("sources", [])],
        }
        for entry in catalogue["entries"]
    ]
    owner_product = catalogue.get("owner_product")
    if owner_product:
        registry.append({
            "id": owner_product["id"],
            "name": owner_product["name"],
            "aliases": [],
            "urls": [],
        })

patterns = {}
def add(term, tool):
    if term and len(term.strip()) > 1:
        patterns.setdefault(term.strip().casefold(), set()).add(tool)

shared = {'github.com','foundryvtt.com','youtube.com','store.steampowered.com','kickstarter.com','patreon.com','itch.io','reddit.com','docs.google.com','drive.google.com','apps.apple.com','play.google.com','drivethrurpg.com'}
for x in registry:
    for term in [x['name'],*x['aliases']]:
        if isinstance(term,str):
            add(term,x['id'])
    for link in x['urls']:
        if not isinstance(link,str):
            continue
        u = urllib.parse.urlsplit(link)
        domain=(u.hostname or '').removeprefix('www.')
        path = u.path.strip('/').split('/')
        if not domain or domain in {'reddit.com','redd.it','i.redd.it','preview.redd.it'}:
            continue
        if domain.endswith('.itch.io') and path[0]:
            add(domain+'/'+path[0],x['id'])
        elif domain in shared:
            if domain in {'apps.apple.com','play.google.com'}:
                if domain == 'apps.apple.com':
                    m=re.search(r'/id[0-9]+',u.path)
                    if m:
                        add(m.group().removeprefix('/'),x['id'])
                else:
                    for v in urllib.parse.parse_qs(u.query).get('id',[]):
                        add(v,x['id'])
            elif len(path)>1:
                add(domain+'/'+"/".join(path[:2]),x['id'])
        else:
            add(domain,x['id'])

aliases={"azgaar":["azgaar"],"aazgars":["azgaar"],"wonder draft":["wonderdraft"],"dungeon draft":["dungeondraft"],"hexer":["hexer","hexer-jonaspeheim","blogofholding-hexer"],"hexkit":["hex-kit"],"hexmap studio":["lidarion-hexmap-studio","hex-map-studio-spass"],"fvtt":["foundry-vtt"],"foundry vtt":["foundry-vtt"],"foundry":["foundry-vtt"],"foundryvtt":["foundry-vtt"],"campaign cartographer":["cc3"],"campaign cartographer 3":["cc3"],"photoshop":["photoshop"],"roll 20":["roll20-vtt"],"donjon.bin":["donjon"],"donjon":["donjon"],"obsidian leaflet":["obsidian-leaflet"],"leaflet":["obsidian-leaflet"],"hexatlas":["hexatlas-nerdygm","hexatlas-hexfoundry","hexatlas-app-shadowdark"],"sandbox campaign manager":["dragonsdrinkfree-sandbox-campaign-manager-public"]}
aliases.update({"illustrator":["illustrator"],"adobe ai":["illustrator"],"inkarnet":["inkarnate"],"incarnate maps":["inkarnate"],"wondercraft":["wonderdraft"],"ms paint":["ms-paint"],"gnu image manipulation program":["gimp"]})
for name, ids in aliases.items():
    for i in ids:
        add(name,i)

def dictionary_pattern(patterns):
    # Separate alternatives by their first character so unrelated tool names
    # are skipped immediately at each word boundary.
    groups = {}
    exceptional = {"İ": "I", "K": "K"}
    for term in sorted(patterns, key=lambda value: (-len(value), value)):
        initial = term[0].upper()
        initial = exceptional.get(initial, initial)
        groups.setdefault(initial, []).append(term)
    branches = []
    for terms in groups.values():
        initial_by_spelling = {term[0] for term in terms}
        if len(initial_by_spelling) != 1:
            branches.extend(re.escape(term) for term in terms)
            continue
        initial = re.escape(terms[0][0])
        suffixes = "|".join(re.escape(term[1:]) for term in terms)
        branches.append(initial + "(?:" + suffixes + ")")
    return re.compile(r"(?<!\w)(?:" + "|".join(branches) + r")(?!\w)", re.I)

reg = dictionary_pattern(patterns)
them=re.compile(r'\b(?:hex(?:agon(?:al)?)?(?:s|es)?|hexcrawl\w*|hex[ -]*(?:crawl|map|grid)\w*|hexplor\w*|(?:region(?:al)?|world|continent(?:al)?|overland|wilderness|sector|kingdom)\s+maps?|gazetteer)\b',re.I)
geo=re.compile(r'\b(?:hex\w*|cartograph\w*|map\w*|region\w*|wilderness|overland|terrain|campaign|generat\w*)\b',re.I)
url_pat=re.compile(r'https?://[^\s<>\]\)]+')
def excerpt(body):
    windows=[]
    until=300
    for rx in (reg,them):
        for m in rx.finditer(body):
            if len(windows)>=4:
                break
            if m.start()>until-30:
                start=max(0,m.start()-70)
                until=min(len(body),m.end()+105)
                windows.append(body[start:until])
    text=body[:300]+(' […] '+' […] '.join(windows) if windows else '')
    return url_pat.sub(lambda m:'[URL '+m.group().split('/')[2]+']',text)

folder=pathlib.Path(sys.argv[1])
scans, candidates, ids = [], {}, set()
for f in sorted(folder.glob('*.json')):
    payload=f.read_bytes()
    x=json.loads(payload)
    rows=x.pop('rows')
    x['sha256']=hashlib.sha256(payload).hexdigest()
    x['times']={r['id']:r['created_utc'] for r in rows}
    ids.update(x['times'])
    x['text_unavailable_ids'],x['thematic_ids'],x['registry_ids']=[],[],[]
    for r in rows:
        i=r['id']
        author=r.get('author') or ''
        body=r.get('body') or ''
        if body in ('','[removed]','[deleted]'):
            x['text_unavailable_ids'].append(i)
        raw = {m.group().casefold() for m in reg.finditer(body)} & patterns.keys()
        topical=bool(them.search(body))
        if raw:
            x['registry_ids'].append(i)
        if topical:
            x['thematic_ids'].append(i)
        if author.casefold() in ('','automoderator','[removed]','[deleted]'):
            continue
        if topical or (raw and (geo.search(body) or raw-{'roll20','roll20.net','grass','paint','fg','fgu','foundry','foundry vtt'})):
            path=r.get('permalink') or '/r/'+r['subreddit']+'/comments/'+str(r.get('link_id','')).removeprefix('t3_')+'/_/'+i+'/'
            candidates[i]=dict(id=i,author=author,time=r['created_utc'],terms=sorted(raw),tools=sorted({t for c in raw for t in patterns[c]}),theme=topical,title='',content=excerpt(body),url='https://www.reddit.com'+path if path.startswith('/') else path)
    scans.append(x)
(folder/'scan').write_text(json.dumps(scans,ensure_ascii=False))
(folder/'candidates').write_text(json.dumps(list(candidates.values()),ensure_ascii=False))
print(folder,len(scans),len(ids),len(candidates),sum(not l['verified'] for x in scans for l in x['leaves']))
