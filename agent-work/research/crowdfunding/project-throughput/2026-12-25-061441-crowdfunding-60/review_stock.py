"""Reproducible conservative screening of dated, previously unresolved campaigns."""
import csv, gzip, json, re, sys, zipfile, io
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
root = Path(__file__).parent
repo = root / 'repo/agent-work/research/crowdfunding/project-throughput'
csv.field_size_limit(16_000_000)

def digits(value):
    value = str(value or '')
    return int(value) if re.fullmatch(r'[1-9][0-9]{0,10}',value) else None

def read(path):
    with (gzip.open(path, 'rt') if path.suffix=='.gz' else path.open()) as file:
        return json.load(file)

def walk(o):
    if isinstance(o,list):
        for x in o: yield from walk(x)
    elif isinstance(o,dict):
        yield o
        for x in o.values(): yield from walk(x)

def history():
    observed, denied, historical_routes = defaultdict(set), set(), defaultdict(set)
    initial=set()
    for path in sorted(repo.glob('*/ks-*.tsv.gz')):
        year=int(path.name.rsplit('-',1)[1][:4])
        with gzip.open(path,'rt') as file:
            for line in file:
                key,rule,*other=line.rstrip().split('\t')
                if digits(key):
                    observed[int(key)].add(year)
                    if not rule.startswith('U'):
                        denied.add(int(key));initial.add(int(key))
    man=repo/'published-manual-ks.json'
    if man.is_file():
        for key in read(man):
            if digits(key): denied.add(int(key));initial.add(int(key))
    for path in sorted(repo.glob('*/*')):
        if not (path.name.endswith(('.json','.json.gz')) and re.search(r'decision|guard|verdict|ledger|final|results|adjudication',path.name)):
            continue
        try: data=read(path)
        except (ValueError,OSError) as exc: raise RuntimeError(f'{path}: {exc}') from exc
        if 'guard' in path.name or 'run-native-decisions-by-platform' in path.name:
            keys=data.get('Kickstarter',data.get('keys',[]))
            for key in keys:
                if isinstance(key,str) and key.startswith('Kickstarter:'): denied.add(int(key.split(':',1)[1]))
                elif digits(key) and 'guard' in path.name: denied.add(int(key))
        for obj in walk(data):
            # Previous unresolved or retracted outcomes are also held back conservatively.
            platform=str(obj.get('platform','Kickstarter')).lower()
            key=digits(obj.get('native_id') or obj.get('project_id') or obj.get('id'))
            if platform=='kickstarter' and key and key in observed:
                if any(k in obj for k in ('verdict','status','disposition','decision','classification','rule','evidence','reason','counted')):
                    denied.add(key)
                for k in ('canonical_url','campaign_url','project_url','url'):
                    route=canon(obj.get(k))
                    if route: historical_routes[route].add(key)
    print(json.dumps({'observed':len(observed),'initial_decided':len(initial),'guarded':len(denied),'historical_routes':len(historical_routes)}), file=sys.stderr)
    return observed,denied,historical_routes

def canon(value):
    if not isinstance(value,str): return ''
    u=urlsplit(value)
    if (u.hostname or '').lower() not in ('kickstarter.com','www.kickstarter.com'): return ''
    return '/'.join(u.path.casefold().split('/')[:4]).rstrip('/') if re.match(r'^/projects/[^/]+/[^/]+',u.path) else ''

def utc(value):
    try:
        if str(value).isdigit():
            return datetime.fromtimestamp(int(value),timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        if re.match(r'^20[12][0-9]-\d\d-\d\d \d\d:',value or ''):
            return value[:19].replace(' ','T')+'Z'
    except (ValueError,OverflowError,OSError): pass
    return ''

def read_sources():
    with zipfile.ZipFile(root/'april.zip') as archive:
        for index,row in enumerate(csv.DictReader(io.TextIOWrapper(archive.open(archive.namelist()[0]),encoding='utf-8-sig')),1):
            yield ('april',index,row,utc(row['launched_at']),row.get('project_url',''),'/'.join(filter(None,[row['category_parent_name'],row['category_name']])).lower())
    with (root/'bit.csv').open(encoding='utf-8-sig',errors='strict') as file:
        for index,row in enumerate(csv.DictReader(file),1):
            try: url=json.loads(row.get('urls') or '{}').get('web',{}).get('project','')
            except (ValueError,AttributeError): url=''
            yield ('bit',index,row,utc(row['launched_at']),url,(row.get('category') or '').lower())
    # Wood's two-digit dates lack an explicit timezone. Only use them with a
    # matched Kickstarter ID and matching calendar day from the full archives.
    with (root/'wood.csv').open(encoding='utf-8-sig',errors='replace') as file:
        for index,row in enumerate(csv.DictReader(file),1):
            yield ('wood',index,row,'20'+row['launched_at']+'T00:00:00Z' if re.fullmatch(r'\d\d-\d\d-\d\d',row.get('launched_at') or '') else '', '',(row.get('Categories') or '').lower())

HOLD=re.compile(r'(?ix)\b(?:role[\s-]*play(?:ing)?|r[.\s]?p[.\s]?g|ttrpg|table[\s-]*top|d\s*&\s*d|dnd|d20|pathfinder|hex(?:es|agonal|crawl|map)?|wargam\w*|dungeons?|dice|board[\s-]*games?|miniature\w*|fantasy\s+maps?|cartograph\w*|map\s*(?:editor|generator|maker|tool|pack|tiles?)|campaign\s+setting|adventure\s+module|sandbox|зин|настольн\w*|ролев\w*|jeu\s+de\s+r[oô]le|jdr|juego\s+de\s+rol|rollenspiel|桌上角色扮演|テーブルトーク)\b')
RULES={
'film':('film & video', r'\b(?:feature|short|animated|student|independent|experimental|documentary|debut)\s+(?:film|movie|documentary)\b|\b(?:film|movie|documentary)\s+(?:production|premiere|festival|screening|crew|post-production)\b|\b(?:cortometraje|largometraje|kurzfilm|spielfilm|documentaire|court.m[ée]trage|featurette|screenplay|docuseries|webseries|motion picture|independent cinema|short doc)\b|\b(?:television|tv|web)\s+(?:series|pilot|show)\b'),
'music':('music',r'\b(?:record|recording|release|releasing|produce|press|mix|master|fund|finish|debut|studio|new|first|second|third|full.length|solo|christmas|live|acoustic|vinyl|digital|original)\s+(?:(?:my|our|an?|the|upcoming|next|own|full.length|studio|live|acoustic|original|new|debut|first|second|third)\s+){0,4}(?:album|ep|cd|lp|single|record)\b|\b(?:crowdfund|finance|help|support|produire|enregistrer|grabar|recording|producing)\b.{0,60}\b(?:album|concert|m[úu]sica|disco|platten|sinfon[íi]a)\b|\b(?:alben|konzert\w*|musique classique|recital|orchestral recording|music video|marching band|concert tour|musical instrument)\b'),
'stage':('theater,dance',r'\b(?:stage|theat(?:er|re)|dance|ballet|opera|circus|comedy|cabaret|puppet|improv|choreograph\w*)\s+(?:performance|company|production|festival|show|tour|workshop|recital|ensemble|class(?:es)?)\b|\b(?:performing\s+arts|fringe\s+festival|ballet|choreograph\w*|contemporary dance|dance troupe)\b'),
'print_media':('publishing,comics',r'\b(?:picture\s+book|children.s\s+book|illustrated\s+(?:memoir|poetry|nonfiction)|book\s+of\s+(?:poems|recipes|photographs|essays|interviews)|biograph\w*|autobiograph\w*|cookbook|poetry|comic\s+book|comic\s+strip|graphic\s+novel|novela|livre\s+de\s+cuisine|bande\s+dessin[ée]e)\b'),
'physical':('art,crafts,design,fashion,technology,photography,food',r'\b(?:handmade|hand-crafted|handcrafted|custom-made|sterling\s+silver|stainless\s+steel|vegan\s+leather|organic\s+cotton|hand-poured|waterproof|washable|artisan|artisan-made|hand-knitted|reusable|rechargeable|portable)\b.{0,36}\b(?:bracelet|necklace|earrings|shoes|boots|bag|wallet|knife|socks|shirts?|gloves|jacket|clothing|scarves|pillows?|towel|bottle|razor|mugs?|straws?|sleeping\s+bag|charger|batter\w*|camera|fan|toothbrush|pen|candles?|soap)\b|\b(?:sourdough\s+bakery|coffee\s+(?:shop|roaster|grinder)|hot\s+sauce|food\s+truck|taproom|microbrewery|urban\s+farm|craft\s+beer|coffee\s+table\s+book|enamel\s+pins?|art\s+exhibition|photography\s+exhibition|darkroom|ceramic\s+studio|leather\s+wallet|phone\s+case)\b'),
'explicit_software':('technology,games,design',r'\b(?:android|iphone|ios|web|mobile)\s+app\b.{0,56}\b(?:shopping|restaurant|grocery|language learning|fitness|nutrition|date night|health|dating|recipe|calorie|cooking|recipes|parenting|pets|meditation|delivery|expense|toothbrush|driving|workout)\b|\b(?:video\s+game|computer\s+game)\b.{0,55}\b(?:steam|xbox|playstation|windows|android|ios|pc|console)\b'),
'public_service':('community,journalism,food,technology,publishing',r'\b(?:community|school|church|shelter|homeless|animal|youth|senior|public)\s+(?:garden|food pantry|library|shelter|kitchen|refuge|outreach|rescue|newspaper)\b.{0,55}\b(?:build|renovat|open|establish|fund|improv|new|operat|repair|suppl)\w*\b|\b(?:build|renovat|open|establish|fund|improv|new|operat|repair|suppl)\w*\b.{0,55}\b(?:food pantry|animal shelter|community garden|community kitchen|community center|school library|animal sanctuary|wetland restoration)\b')
}
rules={k:(cat.split(','),re.compile(rx,re.I)) for k,(cat,rx) in RULES.items()}

def classify(title,pitch,category):
    if len(title)<3 or len(re.findall(r'[^\W\d_]+',pitch))<5:return None
    content=' '.join((title+' '+pitch).split())
    if HOLD.search(content):return None
    category=category.split('/')[0]
    # Require explicit concordant deliverable; category alone never decides.
    for rule,(categories,pattern) in rules.items():
        if category in categories and (match:=pattern.search(content)): return rule,match.group()
    return None

def main():
    observed,denied,historical_routes=history()
    records,dates,routes,known_routes,leads={},defaultdict(set),defaultdict(set),{},{}
    for feed,index,row,date,url,category in read_sources():
        key=digits(row.get('id'));slug=row.get('slug') or ''
        route=canon(url)
        if key and route: routes[route].add(key)
        if not key or key not in observed or key in denied or not date or not ('2010'<=date[:4]<='2026') or date >= '2026-12-04': continue
        dates[key].add(date[:10]);route=canon(url)
        if route:routes[route].add(key);known_routes[key]=route
        if len(observed[key])!=1 or int(date[:4]) not in observed[key]: continue
        if feed!='wood' and route: leads.setdefault(key,(date,url,feed,index))
        title=(row.get('name') or '').strip();pitch=(row.get('blurb') or '').strip()
        match=classify(title,pitch,category)
        if HOLD.search(title+' '+pitch): records.setdefault(key,{'seen_protected':False,'matches':[]})['seen_protected']=True
        if match:
            rec=records.setdefault(key,{'seen_protected':False,'matches':[]})
            rec['matches'].append([feed,index,date,title,category,match[0],match[1][:95]])
    tally=Counter(); batches=defaultdict(list); rejects=[]
    for key,rec in records.items():
        if not rec['matches']:continue
        route=known_routes.get(key)
        if rec['seen_protected'] or len(dates[key])!=1 or not route or len(routes[route]|historical_routes.get(route,set()))!=1 or key not in leads:
            tally['protected_or_identity_ambiguous']+=1
            rejects.append([key,'protected_or_identity_ambiguous'])
            continue
        match=sorted(rec['matches'],key=lambda x: (x[0]=='wood',int(x[2][:4])>2018,x[0],x[1]))[0]
        date,url,identity_feed,identity_index=leads[key]
        batch='kickstarter-early' if int(date[:4])<=2018 else 'kickstarter-later'
        batches[batch].append([key,date,match[0],match[1],url,match[2][:10],match[3],match[4],match[5],match[6],identity_feed,identity_index])
        tally[batch]+=1
    for name,rows in batches.items():
        with (root/(name+'.ndjson')).open('w',encoding='utf-8') as file:
            for row in sorted(rows,key=lambda a:(a[1][:4],a[0])): file.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
    (root/'held.ndjson').write_text(''.join(json.dumps(row)+'\n' for row in rejects))
    print(json.dumps(tally))
if __name__=='__main__':main()
