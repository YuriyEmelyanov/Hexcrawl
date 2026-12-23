"""Rank date-validated unresolved full stories for direct scope decisions."""
from collections import defaultdict, Counter
import json
from pathlib import Path
import re
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

root=Path(__file__).parent
closed=set(json.loads((root/"r5-throughput-exact-known-for-next.json").read_text()))
for name in ("r6-xridge-explicit.json","r6-kickstarter-ranked.json","r6-localized-offers.json","r6-xridge-ranked.json","r6-master-first.json","r6-master-affirmative.json","r6-other-original-ranked.json","r6-master-second.json","r6-master-specific-formats.json"):
    closed.update(row["native_id"] for row in json.loads((root/name).read_text()))
closed.update((244108867,616278024,900158115,1623928728,1858195447))
guard=re.compile(r"\b(?:hex(?:es|agon\w*|crawl\w*| map)|(?:d\s*&\s*d)|rpgs?|ttrpgs?|game ?masters?|"
                 r"table[ -]top|role[ -]?play\w*|dungeons? and dragons|"
                 r"board games?|campaign settings?|gamebooks?|dungeons? crawl|miniatures?|"
                 r"cartograph\w*|build a world|game nights?|dice|playing cards|map makers?|"
                 r"video games?|kickstarter exclusive minis|warhammer)\b",re.I)
training=[
("culture","concert cast performance dance theatre stage tickets rehearsal ensemble costumes theatrical musicians choreography songwriter music band singer producer album composer"),
("culture","documentary film interviews film production public cinema festival screening post production crew editing premiere footage independent director shooting feature screenplay actors scripts"),
("culture","studio album singer songwriter musicians guitar original tracks mastering album music new single vinyl pressing CD physical production recording sound studio engineering songs"),
("printed","photography art book print photography hardcover limited edition photographs portrait fine art printer coffee table book illustration distribution paperback journal gallery museum"),
("printed","comic book graphic novel art print illustrated comic printing issue chapter author childrens literature childrens book childhood reading bedtime rhyming education publication"),
("everyday","home garden kitchen portable device cookware coffee brewing cooking blender materials steel stainless wall mounted spoon consumer utensil designer wood kitchenware"),
("everyday","a solid leather jacket messenger bag backpack practical clothing design wool cotton sewing earrings resin wearable apparel glasses materials titanium dial buckle straps"),
("services","community kids school support class children classroom youth teaching facility learning library language literacy neighborhood social development local school student workshop educational books"),
("services","micro brewery food truck catering cooking pub restaurant commercial kitchen ingredient food production bakery beer small business local town community retail production start shop"),
("tech","electronics charger charging smartphone phone circuit USB rechargeable volts power smart battery sensor screen device amplifier headphones sound raspberry arduino mounting laptop"),
("tech","bike tires bicycle pedals saddle stem handlebars bag commuter access bike wearable mount frame tool storage cycling rack carrier running sport durable lightweight backpack"),
]
rows=[]
stories=[]
for row in json.loads((root/"2016-other-original-stories.json").read_text())["rows"]:
    if int(row["native_id"]) in closed or row["guard"]:
        continue
    story=" ".join(row["public_description"].split())
    pitch=" ".join(row["pitch"].split())
    if len(story)<280 or guard.search(row["title"]+" "+pitch+" "+story):
        continue
    rows.append({**{k:v for k,v in row.items() if k not in ("public_description","public_rewards","guard")},"story_intro":story[:650],"reward_intro":row["public_rewards"][:450],"native_id":int(row["native_id"]),"launch_year":int(row["launch_year"])})
    stories.append(row["title"]+" "+pitch+" "+pitch+" "+story[:2100])
vectorizer=TfidfVectorizer(ngram_range=(1,2),min_df=2,sublinear_tf=True,dtype=np.float32,max_features=110000)
x=vectorizer.fit_transform(stories+[doc for _,doc in training])
scores=(x[:-len(training)] @ x[-len(training):].T).toarray()
ranked=defaultdict(list)
for row,vals in zip(rows,scores):
    i=np.argmax(vals)
    ranked[training[i][0]].append((float(vals[i]),row))
result=[]
for name,block in sorted(ranked.items()):
    for score,row in sorted(block,key=lambda x:x[0], reverse=True)[:21]:
        result.append(dict(row,topic=name,score=round(score,6)))
(root/"r6-other-original-ranked-second.json").write_text(json.dumps(result,ensure_ascii=False))
print(len(rows),len(result),Counter(r["topic"] for r in result))
