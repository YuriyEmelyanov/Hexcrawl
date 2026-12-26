"""Select original, already-known archival Gamefound launches awaiting a verdict."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys
import reconcile

archive="2026-12-20-212016-kickstarter-continuation-gamefound-2024-2026-native-archive-b/gamefound-pass-all-withheld.json.gz"
def main():
    repo,before,folder=map(Path,sys.argv[1:])
    _, prior=reconcile.replay(repo,before)
    root=repo/reconcile.CROWDFUNDING
    historic=root/"2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
    guarded={str(n) for item in reconcile.read(historic)["parts"]
             for n in reconcile.read(repo/item["ref"]).get("Gamefound",[])}
    proof=root/archive
    counts=Counter()
    seen=set()
    with gzip.open(proof,"rt") as source,(folder/"gamefound-stock.ndjson").open("w") as out:
        for record in json.load(source):
            p=record.get("project",{})
            n=record.get("native_id")
            route=record.get("verified_first_party_route")
            pitch=p.get("shortDescription")
            title=p.get("projectName") or p.get("name")
            if not (isinstance(n,int) and n==p.get("projectID") and p.get("originalType")==1 and record.get("launch_year") in (2024,2025,2026) and route==record.get("native_route") and record.get("source_sha256") and title and pitch):
                continue
            if n in seen or ("Gamefound",n) in prior or str(n) in guarded:
                continue
            seen.add(n)
            counts[record["status"]]+=1
            r={"platform":"Gamefound","native_id":n,"title":title,"pitch":pitch,
               "launch_utc":p["campaignStart"],"canonical_url":"https://gamefound.com/en"+route,
               "archive":proof.relative_to(repo).as_posix(),"source_sha256":record["source_sha256"],
               "capture":record["capture"]["timestamp"],"prior_status":record["status"]}
            print(json.dumps(r,ensure_ascii=False),file=out)
    print(json.dumps(counts))
if __name__=="__main__":
    main()
