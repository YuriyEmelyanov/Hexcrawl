"""Reconcile and rank early Kickstarter creator blurbs from the pinned Wood sample."""
import collections
import csv
from datetime import datetime
import hashlib
from importlib import import_module
import json
from pathlib import Path
import re
import sqlite3

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

root=Path(__file__).parent
base=import_module("2257_kickstarter_specific_pitch")
history=base.excluded_keys()
for name in ("r5-throughput-exact-known-for-next.json","0050-current-native-keys.json"):
    history.update(json.loads((root/name).read_text()))
raw=root/"0049-MasterKickstarter.csv"
ref="https://github.com/LeGriffon/Kickstarters_Data_Analysis/blob/c8f180c89312b2a89335b30b3a6075d9f6117880/Dataset/MasterKickstarter.csv"
source_groups=collections.defaultdict(list)
routes=collections.defaultdict(set)
tally=collections.Counter()
with raw.open(newline="",encoding="utf-8-sig",errors="strict") as source:
    csvrows=csv.DictReader(source)
    previous=csvrows.line_num
    for v in csvrows:
        line=previous+1
        previous=csvrows.line_num
        tally["raw_rows"]+=1
        native=v.get("id","")
        name=v.get("name","").strip()
        slug=v.get("slug","").strip().casefold()
        pitch=" ".join(v.get("blurb","").split())
        date="20"+v.get("launched_at","")
        outcome=v.get("status")
        if not native.isdecimal() or not name or not re.fullmatch(r"[a-z0-9][a-z0-9-]+",slug) or not re.fullmatch(r"20\d\d-\d\d-\d\d",date):
            tally["missing_native_identity"]+=1
            continue
        try:
            datetime.strptime(date,"%Y-%m-%d")
        except ValueError:
            tally["invalid_date"]+=1
            continue
        if not "2010-01-01"<=date<"2019-01-01":
            tally["outside_priority_years"]+=1
            continue
        nid=int(native)
        key=(slug,date)
        routes[key].add(nid)
        source_groups[nid].append((name,slug,pitch,date,outcome,line))
cache=collections.defaultdict(list)
for filename in ("1621-creator-cache.sqlite","171944-bitmorse-source.sqlite"):
    with sqlite3.connect(root/filename) as database:
        for record in database.execute("select * from archives"):
            if record[0] in source_groups:
                cache[record[0]].append(record)
original_open={r[1] for r in map(json.loads,(root/"r5-kickstarter-next-cache-keys.jsonl").open())}
scope_guard=re.compile(r"\b(?:hex(?:es|agonal|crawl\w*| grids?)|rpg\w*|table[ -]top|role[ -]?play\w*|"
                       r"gamebook\w*|dice|miniatures?|D\s*&\s*D|Dungeons and Dragons|"
                       r"board[ -]?game|card[ -]?game|scenario pack|adventure module|"
                       r"mapping|map generator|maps?|interactive fiction|playable world|dungeon master|"
                       r"pen[ -]and[ -]paper|roll to|character sheet|cartograph\w*)\b",re.I)
usable=[]
full_scope_candidates=[]
collisions=[]
norm=lambda s:" ".join((s or "").casefold().split())
for nid,repeats in source_groups.items():
    if nid in history:
        tally["previously_decided"]+=1
        continue
    by_signature={(norm(r[0]),r[1],r[3]) for r in repeats}
    if len(by_signature)!=1:
        collisions.append((nid,"multiple_titles_slugs_or_dates"))
        continue
    title,slug,pitch,date,outcome,line=max(repeats,key=lambda r:len(r[2]))
    if len(routes[slug,date])!=1:
        collisions.append((nid,"shared_slug_and_date"))
        continue
    old=cache.get(nid,[])
    if old and any(r[5] and r[5].split("?")[0].rstrip("/").lower().split("/")[-1]!=slug for r in old):
        collisions.append((nid,"conflicting_slug_with_cache"))
        continue
    if old and any(r[2] and r[2][:4]!=date[:4] for r in old):
        collisions.append((nid,"launch_year_disagreement"))
        continue
    urls=[r[5] for r in old if r[5] and r[5].startswith("https://www.kickstarter.com/projects/")]
    row=dict(platform="Kickstarter",native_id=nid,launch_year=int(date[:4]),launch_date_as_reported=date,
             launched_at_precision="source calendar day; corroborate date at year boundaries",
             title=title,pitch=pitch,canonical_slug=slug,canonical_url=urls[0] if urls else None,
             outcome_as_reported=outcome,source_url=ref+"#L"+str(line),
             source_locator={"file":"MasterKickstarter.csv","physical_line":line,"raw_native_id":nid})
    if date.endswith(("-01-01","-12-31")) and not any(r[2] and r[2].startswith(date) for r in old):
        collisions.append((nid,"timezone_sensitive_year_boundary"))
        continue
    if len(pitch)<39 or len(pitch.split())<6:
        tally["insufficient_pitch"]+=1
        continue
    tally["eligible_author_pitches"]+=1
    tally["not_in_cached_next_queue"]+=nid not in original_open
    tally["not_in_previous_two_pitch_caches"]+=not old
    row["source_enrichment"]=not old or all(norm(r[6])!=norm(pitch) for r in old)
    tally["novel_pitch_by_id"]+=row["source_enrichment"]
    if scope_guard.search(title+" "+pitch+" "+" ".join((r[1] or "")+" "+(r[6] or "") for r in old)):
        full_scope_candidates.append(row)
        continue
    usable.append(row)
training=[
("publications","cookbook recipes cooking chef cookbook culinary self publish print recipes family kitchen poetry book poems illustrated children's book children narrative picture book printing literary novel paperback nonfiction photography photo prints"),
("performance","chamber music opera orchestra studio album tracks music recording guitars musician recording vinyl CDs music songs singer songwriter band studio music launch dance production theatre play stage performance cast acting"),
("screen","short film documentary filmed cinema feature editing film festivals filmmaker crew actor screen movie funding film production documentary cinematography script postproduction Premiere"),
("commerce","independent cafe cafe catering menus restaurant pub bakery craft brewery coffee beer baker bread cooking food truck snacks pastries local sustainable ingredients handmade chocolate retail"),
("physical","furniture woodworking stainless steel home household bicycle tools outdoors lamp electrical lamp solar battery electricity phone charger iPhone case camera accessories bike storage travel hardware camping"),
("craft","arts handmade jewelry sterling silver pendant decoration clothing apparel t-shirts locally made cotton illustration art print portrait photograph earrings handmade crafting vegan natural organic soap skincare"),
("service","classroom curriculum teaching educator school students community center language learning classes educational service app accessibility local community development training sports physical fitness"),
]
texts=[row["title"]+" "+row["pitch"]+" "+row["pitch"] for row in usable]
vec=TfidfVectorizer(ngram_range=(1,2),min_df=2,sublinear_tf=True,dtype=np.float32,max_features=100000)
x=vec.fit_transform(texts+[doc for _,doc in training])
scores=(x[:-len(training)] @ x[-len(training):].T).toarray()
ranked=collections.defaultdict(list)
for row,vals in zip(usable,scores):
    i=np.argmax(vals)
    ranked[training[i][0],row["source_enrichment"]].append((float(vals[i]),row))
ordered=[]
initial=[]
for (label,enriched),bundle in sorted(ranked.items()):
    batch=[dict(row,topic=label,rank_score=round(s,6)) for s,row in sorted(bundle,key=lambda v:v[0],reverse=True)]
    ordered.extend(batch)
    initial.extend(batch[:(23 if enriched else 16)])
stats={"source_ref":ref,"blob":"499c5a9e84ecfe804bf27135b5f2694f80616690","source_size":raw.stat().st_size,"source_sha256":hashlib.sha256(raw.read_bytes()).hexdigest(),
       "tally":tally,"identity_or_date_holds":len(collisions),"thematic_holds":len(full_scope_candidates),
       "non_thematic_candidates":len(usable),"initial_priority_sample":len(initial),"new_pitch_candidates_by_year":dict(sorted(collections.Counter(r["launch_year"] for r in usable if r["source_enrichment"]).items()))}
for name,x in (("r6-master-inventory.json",stats),("r6-master-first.json",initial),("r6-master-all-ranked.json",ordered),
               ("r6-master-thematic.json",full_scope_candidates),("r6-master-identity-holds.json",collisions)):
    (root/name).write_text(json.dumps(x,ensure_ascii=False))
print(json.dumps(stats))
