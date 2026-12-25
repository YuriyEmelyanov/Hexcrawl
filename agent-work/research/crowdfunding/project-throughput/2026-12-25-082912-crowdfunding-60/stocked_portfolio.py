"""Reproducible project-level residual queue with exact identity and all pitch witnesses."""
import json,re,sqlite3
from collections import Counter, defaultdict
from pathlib import Path
from review_stock import HOLD,canon,digits,history,root
import review_profile

def prior_ids():
    paths=(*root.glob('kickstarter-*.ndjson'),*root.glob('concrete-*.ndjson'),
      *(root/(n+'.ndjson') for n in ('profile-offers','prepared-offers','specific-early','specific-later','alternate-offers','multilingual-purpose','independent-snapshot-offers','warc-verified-product')))
    out=set()
    for path in paths:
        if path.exists():
            for line in path.open():
                row=json.loads(line)
                out.add(row[0] if isinstance(row,list) else row['native_id'])
    return out

scope_hold=re.compile(r'(?i)\b(?:5e|5th\s+edition|regional\s+map|wilderness\s+encounter|dmg|osr|game\s+master|sandbox|point\s*crawl|world.?building|roll\s*20|foundry\s+vtt|boardgame\w*|tabletop\w*)\b|桌遊|桌游|六角格|テーブルトーク')

def main():
    hashes=json.loads((root/'third-snapshots.json').read_text())
    review_profile.WEB_ARCHIVES.update(hashes)
    observed,guard,historical_routes=history()
    guard.update(prior_ids())
    routes,found,observed_days,project_routes=defaultdict(set),{},defaultdict(set),defaultdict(set)
    protected=set()
    sighting={}
    for archive, index, row, date, url, category in review_profile.feeds():
        key=digits(row.get('id'))
        route=canon(url)
        if key and route:
            routes[route].add(key)
        if not key or key in guard or key not in observed or not ('2010'<=date[:4]<='2026') or date >= '2026-12-04':
            continue
        observed_days[key].add(date[:10])
        if len(observed[key])!=1 or int(date[:4]) not in observed[key]:
            continue
        if route:
            project_routes[key].add(route)
            if archive!='wood':
                sighting.setdefault(key,(date,url,archive,index))
        t,b=(row.get('name') or '').strip(),(row.get('blurb') or '').strip()
        profile=(row.get('profile_blurb') or '').strip() if dots(row.get('profile_project_id'),key) else ''
        if any(p.search(' '.join((t,b,profile))) for p in (HOLD,review_profile.OTHER_PROTECTED,scope_hold)):
            protected.add(key)
        if t and b and len(b)>=13:
            block=found.setdefault(key,{})
            block.setdefault((t,b,category),(archive,index,date[:10]))
        if t and profile and profile!=b:
            block=found.setdefault(key,{})
            block.setdefault((t,profile,category),(archive+':profile_blurb',index,date[:10]))
    outfile=root/'stocked-residual.sqlite'
    if outfile.exists():
        outfile.unlink()
    tallies=Counter()
    witness_fields=Counter()
    with sqlite3.connect(outfile) as db:
        db.execute('create table project(id integer primary key, utc text, url text, anchor_source text, anchor_row integer, protected integer)')
        db.execute('create table witness(id integer, source text, source_row integer, day text, title text, pitch text, category text)')
        for k,r in found.items():
            if k not in sighting or len(observed_days[k])!=1 or len(project_routes[k])!=1:
                continue
            date,url,archive,ix=sighting[k]
            route=canon(url)
            if routes[route] | historical_routes.get(route,set()) != {k}:
                continue
            p=k in protected
            tallies[(date[:4],p)]+=1
            witness_fields.update(q[0] for q in r.values())
            db.execute('insert into project values (?,?,?,?,?,?)',(k,date,url,archive,ix,int(p)))
            db.executemany('insert into witness values (?,?,?,?,?,?,?)',((k,*v,*w) for w,v in r.items()))
        db.execute('create index witness_by_id on witness(id)')
    c={str(y):{str(p):tallies[(y,p)] for p in (False,True)} for y in sorted({a for a,_ in tallies})}
    info={'unique_verified_pending':sum(tallies.values()),'unique_verified_pending_early':sum(n for (y,_),n in tallies.items() if y<='2018'),
      'witness_count':sum(witness_fields.values()),'profile_witness_count':sum(v for k,v in witness_fields.items() if ':profile_blurb' in k),
      'by_utc_launch_year_and_protected_signal':c,'witnesses_by_source':dict(witness_fields),'file':outfile.name}
    (root/'stocked-portfolio.json').write_text(json.dumps(info,ensure_ascii=False,indent=2))
    print(info,flush=True)

def dots(value,key):
    return digits(value)==key

if __name__=='__main__':
    main()
