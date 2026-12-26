from collections import Counter
import gzip,json,re,sys
from pathlib import Path
import reconcile

def inventory(repo,before,archive):
    _,accepted=reconcile.replay(repo,before)
    guard={str(native) for platform,native in accepted if platform=="Kickstarter"}
    base=repo/reconcile.CROWDFUNDING
    manifest=base/"2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
    for part in reconcile.read(manifest)["parts"]:
        guard.update(str(x) for x in reconcile.read(repo/part["ref"]).get("Kickstarter",[]))
    for p in base.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson"):
        guard.update(str(r["native_id"]) for r in reconcile.read(p))
    with gzip.open(archive,"rt") as source:
        for line in source:
            r=json.loads(line)
            if str(r["native_id"]) not in guard:
                yield r

def main():
    repo,before,archive,out=map(Path,sys.argv[1:])
    counts=Counter()
    with gzip.open(out,"wt") as target:
        for r in inventory(repo,before,archive):
            print(json.dumps(r,ensure_ascii=False),file=target)
            counts[r["launch_utc"][:4]<="2018",r["subcategory"]]+=1
    print(json.dumps([[e,c,n] for (e,c),n in counts.most_common()],ensure_ascii=False))
if __name__=="__main__":main()
