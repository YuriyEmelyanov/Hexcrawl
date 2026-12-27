"""Reconcile additional dated original launches with the saved Kickstarter population floor."""
import json,re
from collections import Counter,defaultdict
from hashlib import sha256
from review_stock import canon,digits,history,root
import review_profile

# The four older bridge snapshots were complete and CRC-checked. Only increase
# the prior bulk union in years whose denominator is wholly a native-ID union.
floor_census_years={2010,2011,2012,2016}
phases={'successful','failed','canceled','cancelled','live','suspended'}
original={}
dec2026='web-2026-12-14.json.gz'
snapshots=json.loads((root/'third-snapshots.json').read_text())
review_profile.WEB_ARCHIVES.update(snapshots)
recent={name for name in snapshots if name[:8] in {'web-2020','web-2021','web-2025'}}
old_years,guard,archived_routes=history()
routes_by_id=defaultdict(set)
ids_by_route=defaultdict(set)
dates=defaultdict(set)
names=defaultdict(set)
for src,index,row,date,url,category in review_profile.feeds():
    nid=digits(row.get('id'))
    route=canon(url)
    if not nid or not route or not date:
        continue
    ids_by_route[route].add(nid)
    routes_by_id[nid].add(route)
    dates[nid].add(date[:10])
    title=(row.get('name') or '').strip()
    if title:
        names[nid].add(title)
    if src not in recent or nid in old_years or not ('2010'<=date[:4]<='2026') or date >= '2026-12-04' or str(row.get('state','')).lower() not in phases:
        continue
    original.setdefault(nid,dict(platform='Kickstarter',native_id=nid,launch_utc=date,canonical_url=url,title=title,source=src,source_row=index,state=row['state'],category=category))
counts=Counter()
data=[]
for nid,row in sorted(original.items()):
    route=canon(row['canonical_url'])
    y=int(row['launch_utc'][:4])
    if len(dates[nid])!=1 or len(routes_by_id[nid])!=1 or len(ids_by_route[route]|archived_routes.get(route,set()))!=1 or not row['title']:
        counts['possible_alias_or_missing_identity']+=1
        continue
    if y in floor_census_years:
        counts['held_in_prior_census_year']+=1
        continue
    if nid in guard:
        counts['held_in_prior_campaign_guard']+=1
        continue
    row['population_rule']='Dated original crowdfunding phase, unique native Kickstarter route and ID not in prior bulk floor; native-ID-union year.'
    data.append(row)
    counts[str(y)]+=1
(root/'additional-known-snapshot-launches.ndjson').write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in data))
(root/'additional-known-snapshot-summary.json').write_text(json.dumps({'source_sha256':{k:v for k,v in snapshots.items() if k in recent},'distinct_pre_reconciliation':len(original),'count_by_utc_launch_year_and_holds':counts,'new_known_launches':len(data),'ever_launched_population':None},ensure_ascii=False,indent=2))
print(counts,len(data))
