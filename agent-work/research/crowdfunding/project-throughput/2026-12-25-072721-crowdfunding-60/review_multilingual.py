"""Find new readable creator offers in three pinned Kickstarter snapshots."""
import json,re
from collections import Counter,defaultdict
from hashlib import sha256
from review_stock import HOLD,canon,digits,history,root
import review_profile
from multilingual_purpose import LANGUAGE_HOLD, LANGUAGE_SIGNATURES

additional={
  'web-2019-12-12.json.gz':'c2d33e309b6cc2b4d3e6fbcfeacd74add79c300b0aef6f8e470bb359f7db9621',
  'web-2024-01-15.json.gz':'14fede994e54ade43c72437521ad08b97f7062bd93621c87285a68f094ff2189',
  'web-2026-12-14.json.gz':'2f2b1bacc6926d12f728d899b093ed462b80fc76d17e93efb8dab29e3f31c18e',
}
review_profile.WEB_ARCHIVES.update(additional)
positive={rule:(cats.split(','),re.compile(rx,re.I)) for rule,(cats,rx) in LANGUAGE_SIGNATURES.items()}
observed,guard,archived_routes=history()
for p in (*root.glob('kickstarter-*.ndjson'),*root.glob('specific-*.ndjson'),root/'alternate-offers.ndjson',root/'profile-offers.ndjson',root/'prepared-offers.ndjson'):
    guard.update(json.loads(row)[0] for row in p.open())
dates,routes,key_routes=defaultdict(set),defaultdict(set),defaultdict(set)
held,witness,anchor=set(),{},{}
unmatched=set()
states=Counter()
for archive,index,row,date,url,category in review_profile.feeds():
    key=digits(row.get('id'))
    route=canon(url)
    if key and route:
        routes[route].add(key)
    if not key or key in guard or not date or not ('2010'<=date[:4]<='2026') or date >= '2026-12-04':
        continue
    if key not in observed:
        if archive in additional and route:
            unmatched.add(key)
        continue
    dates[key].add(date[:10])
    if len(observed[key])!=1 or int(date[:4]) not in observed[key]:
        continue
    if route:
        key_routes[key].add(route)
    if archive!='wood' and route:
        anchor.setdefault(key,(date,url,archive,index))
    title,pitch=(row.get('name') or '').strip(),(row.get('blurb') or '').strip()
    profile=(row.get('profile_blurb') or '').strip() if digits(row.get('profile_project_id'))==key else ''
    if HOLD.search(title+' '+pitch+' '+profile) or review_profile.OTHER_PROTECTED.search(title+' '+pitch+' '+profile) or LANGUAGE_HOLD.search(title+' '+pitch+' '+profile):
        held.add(key)
        continue
    if key in witness:
        continue
    if len(title)<3 or len(pitch)<17:
        continue
    match=None
    if not match:
        text=' '.join((title+' '+pitch).split())
        for code,(cats,pat) in positive.items():
            if category.split('/')[0] in cats and (hit:=pat.search(text)):
                match=(code,hit.group())
                break
    if match:
        states[archive]+=1
        witness[key]=(archive,index,date[:10],title,category,match[0],match[1][:95])
rows=[]
for key,match in witness.items():
    if key in held or len(dates[key])!=1 or len(key_routes[key])!=1 or key not in anchor:
        continue
    date,url,archive,ix=anchor[key]
    if (routes[canon(url)] | archived_routes.get(canon(url),set())) != {key}:
        continue
    ar,ind,day,title,cat,rule,phrase=match
    rows.append([key,date,ar,ind,url,day,title,cat,rule,phrase,archive,ix])
with (root/'multilingual-purpose.ndjson').open('w',encoding='utf-8') as out:
    for row in sorted(rows,key=lambda a:(a[1][:4],a[0])):
        out.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
print({'by_archive':dict(states),'count':len(rows),'unmatched_archive_keys_held_for_population_reconciliation':len(unmatched),'final_count_by_source':dict(Counter(r[2] for r in rows))})
