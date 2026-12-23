"""Measure dated, uniquely routable Kickstarter creator pitches still available after this run."""
from collections import Counter, defaultdict
from datetime import datetime
import hashlib
from importlib import import_module
import json
from pathlib import Path
import sqlite3

root=Path(__file__).parent
base=import_module("2257_kickstarter_specific_pitch")
exclude=base.excluded_keys()
exclude.update(json.loads((root/"r4-legacy-decisions.json").read_text()))
for line in (root/"0000-r5-current-native-decisions.jsonl").open():
    platform,nid,_=json.loads(line)
    if platform=="Kickstarter":
        exclude.add(nid)
exclude.update(r["native_id"] for r in json.loads((root/"r5-local-only-candidates.json").read_text()))
titles=defaultdict(list)
routes=defaultdict(set)
for fn in ["1621-creator-cache.sqlite","171944-bitmorse-source.sqlite"]:
    with sqlite3.connect(root/fn) as connection:
        for nid,title,date,_,_,url,pitch,source,line,member,identity,group in connection.execute("select * from archives"):
            route=base.normalize_route(url)
            if route:
                routes[route].add(nid)
            titles[nid].append((title,date,route,pitch,source,line,member,identity,group))

per_year=defaultdict(Counter)
eligible=[]
for nid, versions in titles.items():
    pairs={(r[1],r[2]) for r in versions if r[1] and r[2]}
    if len(pairs)!=1 or nid in exclude:
        continue
    (date,route),=pairs
    if not "2010-01-01"<=date<"2026-12-04" or route.count("/")!=3 or not route.startswith("/projects/") or len(routes[route])!=1:
        continue
    valid=[r for r in versions if r[1]==date and r[2]==route and r[0] and r[3] and r[4] and r[5]]
    if not valid:
        continue
    title,_,_,pitch,source,line,member,identity,group=max(valid,key=lambda r:len(r[3]))
    year=int(date[:4])
    if len(pitch)<29 or len(pitch.split())<5:
        per_year[year]["shorter_than_29_chars_or_five_words"]+=1
        continue
    per_year[year]["dated_unique_with_nonempty_pitch"]+=1
    per_year[year]["potential_scope_or_geometry"]+=int(bool(base.scope_guard.search(title+" "+pitch)))
    eligible.append((year,nid,source,line,member,group,len(pitch)))

eligible.sort()
path=root/"r5-kickstarter-next-cache-keys.jsonl"
path.write_text("".join(json.dumps(x,separators=(",",":"),ensure_ascii=False)+"\n" for x in eligible))
result={"remaining_distinct_titles_and_substantive_length_creator_pitches":len(eligible),
        "by_utc_launch_year":{y:dict(row) for y,row in sorted(per_year.items())},
        "sources":["Pinned February and December native CSV snapshots","Pinned Bitmorse campaign blurbs"],
        "source_keys_sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
        "criteria":"Date and canonical project path stable across stored observations. Native ID and route unique. Prior decisions and already inspected Common Crawl project queue excluded before counting. At least five words and 29 characters in a sourced creator pitch. This is an input queue of reviews, including cases with insufficient evidence, and does not expand the project numerator.",
        "source_queue_fields":["utc_launch_year","native_id","source_url","physical_row","archive_member","archive_group","pitch_characters"]}
(root/"r5-kickstarter-next-cache-summary.json").write_text(json.dumps(result,ensure_ascii=False))
print(json.dumps(result,ensure_ascii=False))
