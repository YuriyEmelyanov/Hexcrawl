"""Prioritize readable unresolved creator pitches. Similarity is a cue for review only."""
from collections import defaultdict, Counter
from importlib import import_module
import json
from pathlib import Path
import re
import sqlite3

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

root=Path(__file__).parent
native=import_module("2257_kickstarter_specific_pitch")
open_keys={json.loads(line)[1] for line in (root/"r5-kickstarter-next-cache-keys.jsonl").open()}
corpus={}
prior={row["native_id"] for name in ("r5-ranked-rest-candidates.json","r5-ranked-rest-followup.json","r5-ranked-rest-third.json","r5-ranked-rest-fourth.json","r5-ranked-rest-fifth.json","r5-ranked-rest-sixth.json","r5-ranked-rest-seventh.json")
       for row in json.loads((root/name).read_text())}
prior.update(json.loads((root/"r5-throughput-exact-known-for-next.json").read_text()))
guard=re.compile(r"\b(?:game\w*|playtest\w*|capacit\w* to play|travelling through the fictional|"
                 r"venture in a fantasy|interactiv\w*|avatar\w*|world exploration|rules booklet|"
                 r"territorial conquest|collect\w* tokens|powered by our dice|campaign rulebook)\b",re.I)
for fn in ("1621-creator-cache.sqlite","171944-bitmorse-source.sqlite"):
    with sqlite3.connect(root/fn) as db:
        for record in db.execute("select * from archives"):
            nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group=record
            if nid in prior or nid not in open_keys or not pitch or not isinstance(title,str) or not source or not line or len(pitch)<42:
                continue
            if native.scope_guard.search(title+" "+pitch) or guard.search(title+" "+pitch):
                continue
            if nid not in corpus or len(pitch)>len(corpus[nid][6]):
                corpus[nid]=record
training=[
  ("recorded or performed work","a music album lead singer studio recording original songs album release drums electric guitars musicians band single tour music"),
  ("recorded or performed work","short film shooting indie documentary film directed screen production festival original script editing post production actors premiere"),
  ("recorded or performed work","theater production touring performance written playwright cast costume live audience comedy show festival chamber choir classical dance stage choreography"),
  ("published static edition","photography book portraits museum catalog printed photograph art photography portrait hardcover gallery edition photo book coffee table book"),
  ("published static edition","illustrated children picture book reading author illustrations story book printing hardcover book printed publishing manuscript"),
  ("published static edition","written recipe cookbook recipes cooking family kitchen printing cookbook personal baking favorites food dishes cook book"),
  ("dedicated household product","ergonomic consumer design chair solid wood steel base comfort seat leather materials quality crafted furniture chair couch"),
  ("dedicated household product","sustainable interchangeable bamboo utensils food safe stainless steel dishwasher heat durable dishwasher cups silicone storage bowls"),
  ("dedicated household product","organic skin care skincare natural ingredients moisturizing reduce dryness beard balm handmade essential oils coconut skincare soap"),
  ("dedicated household product","lightweight portable camping outdoor hiking backpack shoulder straps carry waterproof nylon gear pounds travel luggage"),
  ("dedicated consumer electronics","geared motor bicycle electric battery rechargeable casing charging battery handlebar travel range miles lightweight riding"),
  ("dedicated consumer electronics","electric power charger solar panel rechargeable battery connect smartphones electrical outlet power portable USB charging architecture watts"),
  ("dedicated consumer electronics","wireless bluetooth headphones music speaker amplifier sound audio adjust tuning stereo sound quality wireless connection"),
  ("dedicated consumer electronics","smartphone stand mobile phone charging dock iPhone tablet phone desk laptop holder hands adjustable cable data storage"),
  ("specific physical food service","artisanal sourdough baked bread bakery oven ingredients produce certified organic coffee bean farm store restaurant locally grown food order"),
  ("specific physical food service","local microbrewery brewery beer brewing brewery production brewing hops tank community tasting brewing cider ingredients tavern renovated"),
  ("specific unrelated service","education education online lesson video course learn teach instructional study language learning workshops writing lessons teacher students"),
  ("specific unrelated service","planning platform service vehicle travel local airline flight bookings hotel rental restaurant meeting event transportation timetable"),
  ("specific unrelated service","health wellness training fitness program workout exercises build muscle physical movement equipment coach clinics strength exercise"),
  ("fashion or personal gear","eyewear sunglasses polarized prescription watch quartz wristwork mechanical handmade titanium watch shoes sock apparel blend everyday hoodie jacket casual wool cotton rain layering"),
  ("visual art physical work","commission watercolor painting original painting acrylic paper canvas landscapes portraits artists photography gallery exhibition sculptures ceramics gallery museum print edition"),
  ("community public institution","school students education classroom curriculum academic institution teachers learning new building youth library books free accessible donation charitable community social neighborhood"),
  ("specialized travel hardware","roof rack cargo carrier camping tent portable hiking bicycle waterproof mounting tools handlebars utility extension efficient camping in the woods bicycle tire folding multipurpose commuter"),
]
texts=[" ".join([r[1],r[6],r[6]]) for r in corpus.values()]
vectorizer=TfidfVectorizer(ngram_range=(1,2),min_df=2,sublinear_tf=True,dtype=np.float32,max_features=130000)
x=vectorizer.fit_transform(texts+[" ".join([doc,doc]) for _,doc in training])
scores=(x[:-len(training)] @ x[-len(training):].T).toarray()
ranked=defaultdict(list)
for row,vals in zip(corpus.values(),scores):
    i=np.argmax(vals)
    s=round(float(vals[i]),5)
    if s<0.08:
        continue
    ranked[(training[i][0],int(row[2][:4])>2018)].append((s,row))
selected=[]
for (kind,late),block in ranked.items():
    for score,row in sorted(block, key=lambda x:x[0], reverse=True)[:(7 if late else 23)]:
        nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group=row
        selected.append(dict(platform="Kickstarter",native_id=nid,launch_year=int(dt[:4]),launch_utc=dt,title=title,
                             pitch=pitch,canonical_url=route,outcome_as_reported=outcome,source_category=category,
                             source_url=source,source_locator={"file_or_archive_member":member,"physical_line":line,
                             "archive_group":group,"identity_source":identity},prioritisation_topic=kind,
                             prioritisation_similarity=score))
selected.sort(key=lambda r:(r["launch_year"]>2018,r["prioritisation_topic"],-r["prioritisation_similarity"],r["native_id"]))
(root/"r6-kickstarter-ranked.json").write_text(json.dumps(selected,ensure_ascii=False))
print("text rows",len(corpus),"candidates",len(selected),Counter(r["prioritisation_topic"] for r in selected))
