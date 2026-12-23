"""Recover in-scope launch years without substituting creation dates for launches."""
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
from importlib import import_module

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

root=Path(__file__).parent
repo=root.parent/"1123"
records=json.loads((repo/"parquet-all-outcomes-result"/"result.json").read_text())
open_undated={int(row[0]) for row in records["pending"] if row[2]=="no_verified_utc_launch"}
history=import_module("2257_kickstarter_specific_pitch").excluded_keys()
for f in ("r5-throughput-exact-known-for-next.json","0050-current-native-keys.json","0056-this-run-native-keys.json"):
    history.update(json.loads((root/f).read_text()))
short={}
for line in (repo/"mallika-published-columns.jsonl").open(encoding="utf-8"):
    ordinal,nid,title,text,cat,status,start,cutoff,launched=json.loads(line)
    if not nid or nid not in open_undated or nid in history:
        continue
    short.setdefault(nid,[]).append((ordinal,title,text,cat,status,start,cutoff,launched))
durations={}
for line in (repo/"mallika-duration-fields.jsonl").open(encoding="utf-8"):
    ordinal,nid,start,cutoff,duration,launched=json.loads(line)
    if nid in short:
        durations[ordinal]=(nid,start,cutoff,duration,launched)
source_ref="https://drive.google.com/file/d/1Q0QBVG7TyS1NwmDCPn0Oyk5NQy9E-2F_/view"
source_sha="2329fa27a8dcf20e6778ad7a084a2d12781972863c1899e701774fa472559745"
scope_guard=re.compile(r"\b(?:hex(?:es|agonal|crawl\w*| grids?)|rpg\w*|table[ -]top|role[ -]?play\w*|"
                       r"gamebook\w*|dice|miniatures?|D\s*&\s*D|Dungeons and Dragons|"
                       r"board[ -]?game|card[ -]?game|scenario pack|adventure module|"
                       r"mapping|map generator|maps?|interactive fiction|playable world|dungeon master|"
                       r"pen[ -]and[ -]paper|roll to|character sheet|cartograph\w*)\b",re.I)
norm=lambda s:" ".join((s or "").casefold().split())
good=[]
pending=[]
steps=Counter()
for nid,repeats in short.items():
    years=set()
    qualified=[]
    states={status for _,_,_,_,status,_,_,ready in repeats if ready and status in ("successful","failed","canceled","cancelled","suspended")}
    if len({s.replace("cancelled","canceled") for s in states})!=1 or len({norm(title) for _,title,*_ in repeats})!=1:
        steps["identity_or_terminal_status_conflict"]+=1
        continue
    for ordinal,title,pitch,cat,status,start,cutoff,ready in repeats:
        if not ready or status not in states or not start or not cutoff or not pitch or not title:
            continue
        if not len(start)>=19 or not len(cutoff)>=19 or not start.endswith("Z") or not cutoff.endswith("Z"):
            continue
        if start>=cutoff or start[:4]!=cutoff[:4] or start[:4] not in ("2022","2023","2024"):
            continue
        check=durations.get(ordinal)
        if not check or check[0]!=nid or check[1]!=start or check[2]!=cutoff or not check[4]:
            continue
        years.add(start[:4])
        qualified.append((ordinal,title,pitch,cat,status,start,cutoff))
    if len(years)!=1:
        steps["no_single_year_bound"]+=1
        continue
    ordinal,title,pitch,cat,status,start,cutoff=max(qualified,key=lambda r:len(r[2]))
    if any(a and b and (a[:4]>start[:4] or b[:4]<start[:4]) for _,_,_,_,_,a,b,ready in repeats if ready):
        steps["conflicting_other_archive_year"]+=1
        continue
    if len(norm(pitch))<38 or len(norm(pitch).split())<6:
        steps["insufficient_pitch"]+=1
        continue
    row=dict(platform="Kickstarter",native_id=nid,launch_year=int(start[:4]),title=title,pitch=pitch,source_category=cat,
             outcome_as_reported=status,created_at=start,deadline=cutoff,date_precision="verified UTC calendar year only",
             date_evidence="The official launch flag and terminal funding status establish launch; the recorded UTC creation and deadline bounds constrain launch to this single year. Exact launch timestamp is unknown.",
             source_url=source_ref,source_locator={"parquet_sha256":source_sha,"row_ordinal":ordinal,"fields":["name","blurb","id","created_at","deadline","is_launched","state"]})
    if any(scope_guard.search((r[1] or "")+" "+(r[2] or "")) for r in repeats):
        pending.append(row)
    else:
        good.append(row)
topics=[
("publications","cookbook recipes cooking chef cookbook culinary self publish print recipes family kitchen poetry book poems illustrated children's book children narrative picture book printing literary novel paperback nonfiction photography photo prints"),
("performance","chamber music opera orchestra studio album tracks music recording guitars musician recording vinyl CDs music songs singer songwriter band studio music launch dance production theatre play stage performance cast acting"),
("screen","short film documentary filmed cinema feature editing film festivals filmmaker crew actor screen movie funding film production documentary cinematography script postproduction Premiere"),
("commerce","independent cafe cafe catering menus restaurant pub bakery craft brewery coffee beer baker bread cooking food truck snacks pastries local sustainable ingredients handmade chocolate retail"),
("physical","furniture woodworking stainless steel home household bicycle tools outdoors lamp electrical lamp solar battery electricity phone charger iPhone case camera accessories bike storage travel hardware camping"),
("craft","arts handmade jewelry sterling silver pendant decoration clothing apparel t-shirts locally made cotton illustration art print portrait photograph earrings handmade crafting vegan natural organic soap skincare"),
("service","classroom curriculum teaching educator school students community center language learning classes educational service app accessibility local community development training sports physical fitness"),
]
texts=[row["title"]+" "+row["pitch"]+" "+row["pitch"] for row in good]
vec=TfidfVectorizer(ngram_range=(1,2),min_df=2,sublinear_tf=True,dtype=np.float32,max_features=100000)
x=vec.fit_transform(texts+[doc for _,doc in topics])
scores=(x[:-len(topics)] @ x[-len(topics):].T).toarray()
ranked=defaultdict(list)
for row,vals in zip(good,scores):
    i=np.argmax(vals)
    ranked[topics[i][0]].append((float(vals[i]),row))
initial=[]
bundle=[]
for label,values in sorted(ranked.items()):
    a=[dict(row,topic=label,rank_score=round(s,6)) for s,row in sorted(values,key=lambda v:v[0],reverse=True)]
    bundle.extend(a)
    initial.extend(a[:20])
summary={"source_ref":source_ref,"source_sha256":source_sha,"previous_no_exact_date_inputs":len(open_undated),"processed_keys":len(short),
         "dated_bounded_with_creator_pitch":len(good)+len(pending),"per_year":Counter(r["launch_year"] for r in good+pending),
         "thematic_holds":len(pending),"input_reasons":steps,"directly_reviewable_candidates":len(good),"initial_priority_sample":len(initial),
         "date_rule":"Actual launch recorded by terminal state and consistent launched flag, bounded between creator intake and deadline in the same UTC year. Campaign duration column is omitted because it can measure creation-to-deadline rather than campaign time.","queue_ref":"r6-mallika-year-ranked.json"}
for name,obj in (("r6-mallika-year-summary.json",summary),("r6-mallika-year-first.json",initial),("r6-mallika-year-ranked.json",bundle),("r6-mallika-year-thematic.json",pending)):
    (root/name).write_text(json.dumps(obj,ensure_ascii=False))
print(json.dumps(summary,ensure_ascii=False))
