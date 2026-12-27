from collections import Counter, defaultdict
from pathlib import Path
import gzip,json,re,sys
sys.path.insert(0,"batch109")
import reconcile
r,prev=Path("hex-source"),Path(sys.argv[1])
_,prior=reconcile.replay(r,prev)
root=r/reconcile.CROWDFUNDING
extras=root/"2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
guard={key[1] for key in prior if key[0]=="Kickstarter"}
for part in reconcile.read(extras)["parts"]:
    guard.update(int(x) for x in reconcile.read(r/part["ref"]).get("Kickstarter",[]) if str(x).isdigit())
for file in sorted(root.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson")):
    guard.update(int(x["native_id"]) for x in reconcile.read(file))
tokens=re.compile(r"\b[a-zA-Z]{2,30}\b")
stop=set("the to and an in of a on for with or as at by you your my we us it our that this them its is has are out up into from between about new more be will were when can how what who help they just have make own all want get needs project here real first one part much".split())
bigrams=defaultdict(Counter)
counts=Counter()
pool=[]
for line in gzip.open("batch97/ks-fields.ndjson.gz","rt"):
    p=json.loads(line)
    if p["native_id"] in guard:
        continue
    year=p["launch_utc"][:4]
    cat=p["subcategory"]
    counts[(cat,year<="2018")]+=1
    if year<="2018":
        words=tokens.findall(p["pitch"].lower())
        bigrams[cat].update(set(w+" "+v for w,v in zip(words,words[1:]) if w not in stop and v not in stop))
    pool.append(p)
print(json.dumps([(a,b,c) for (a,b),c in counts.most_common(125)],indent=1))
for k, n in Counter({k:v for (k,early),v in counts.items() if early}).most_common(30):
    print(k,n,bigrams[k].most_common(18))
with gzip.open("batch111/guarded-stock.ndjson.gz","wt") as out:
    for row in pool:
        print(json.dumps(row,ensure_ascii=True),file=out)
