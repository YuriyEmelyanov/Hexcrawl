"""Use original offer text and publisher categories across archived Kickstarter feeds."""
import json,re,sys
from collections import Counter, defaultdict
from hashlib import sha256
from review_stock import HOLD, canon, digits, history, root
from review_profile import feeds, OTHER_PROTECTED
from second_rules import TYPES

rules = {rule: (categories.split(','),re.compile(pattern,re.I)) for rule,(categories,pattern) in TYPES.items()}
protection = re.compile(r'(?i)\b(?:5e|5th\s+edition|gm\s+screen|adventure\s+paths?|game\s+system|roll\s+20|roll20|foundry\s+vtt|wilderness\s+encounters?|game\s+tables?|gameplay\s+module|overland\s+travel|regional\s+exploration|exploration\s+rules|narrative\s+game|crawl\w*|modular\s+terrain|adventure\s+supplement|campaign\s+map|point\s*crawl)\b')
observed, denied, historical_routes = history()
for path in (*root.glob('kickstarter-*.ndjson'),root/'profile-offers.ndjson',root/'prepared-offers.ndjson'):
    denied.update(json.loads(line)[0] for line in path.open())
dates,routes,known_routes,leads=defaultdict(set),defaultdict(set),defaultdict(set),{}
held=set()
matched={}
samples={}
for archive, index, row, date, url, category in feeds():
    key=digits(row.get('id'))
    route=canon(url)
    if key and route:
        routes[route].add(key)
    if not key or key not in observed or key in denied or not date or date >= '2026-12-04':
        continue
    dates[key].add(date[:10])
    if len(observed[key]) != 1 or int(date[:4]) not in observed[key]:
        continue
    if route:
        known_routes[key].add(route)
    if archive!='wood' and route:
        leads.setdefault(key,(date,url,archive,index))
    title,pitch=(row.get('name') or '').strip(),(row.get('blurb') or '').strip()
    together=title+' '+pitch
    if HOLD.search(together) or OTHER_PROTECTED.search(together) or protection.search(together):
        held.add(key)
        continue
    if key in matched or len(title)<3 or len(re.findall(r'[^\W\d_]+',pitch))<6:
        continue
    for name,(categories,rx) in rules.items():
        if category.split('/')[0] not in categories:
            continue
        if hit:=rx.search(' '.join(together.split())):
            matched[key]=(archive,index,date[:10],title,category,name,hit.group())
            samples[key]=pitch
            break
counts=Counter()
data=defaultdict(list)
audit=defaultdict(list)
for key,match in matched.items():
    if key in held or len(dates[key])!=1 or len(known_routes[key])!=1 or key not in leads:
        continue
    date,url,archive,ix=leads[key]
    route=canon(url)
    if (routes[route] | historical_routes.get(route,set())) != {key}:
        continue
    batch='specific-early' if int(date[:4])<=2018 else 'specific-later'
    ar,ind,day,title,cat,rule,phrase=match
    data[batch].append([key,date,ar,ind,url,day,title,cat,rule,phrase,archive,ix])
    audit[rule].append([sha256(str(key).encode()).hexdigest()[:10],key,title,phrase,samples[key]])
    counts[batch,rule]+=1
for batch,items in data.items():
    with (root/(batch+'.ndjson')).open('w', encoding='utf-8') as target:
        for record in sorted(items,key=lambda r:(r[1][:4],r[0])):
            target.write(json.dumps(record,ensure_ascii=False,separators=(',',':'))+'\n')
(root/'second-audit.json').write_text(json.dumps({typ:sorted(rows)[:18] for typ,rows in audit.items()},ensure_ascii=False,indent=2))
print({name:len(rows) for name,rows in data.items()},counts,flush=True)
