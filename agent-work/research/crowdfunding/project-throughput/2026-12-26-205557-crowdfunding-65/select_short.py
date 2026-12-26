"""Reapply the existing native ID guards to retained short previews."""
import argparse
import gzip
import json
from hashlib import sha256
from pathlib import Path
import reconcile

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("checkpoint",type=Path)
    parser.add_argument("index",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--count",type=int,required=True)
    opt=parser.parse_args()
    _, seen=reconcile.replay(opt.repo,opt.checkpoint)
    guard={key[1] for key in seen if key[0]=="Kickstarter"}
    base=opt.repo/reconcile.CROWDFUNDING
    manifest=base/"2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
    for part in reconcile.read(manifest)["parts"]:
        guard.update(int(x) for x in reconcile.read(opt.repo/part["ref"]).get("Kickstarter",[]) if str(x).isdigit())
    for path in base.glob("*-crowdfunding-65/kickstarter*-holds*.ndjson"):
        guard.update(int(row["native_id"]) for row in reconcile.read(path))
    with gzip.open(opt.index,"rt") as file:
        confirmed=[row for ln in file for row in [json.loads(ln)] if int(row["native_id"]) not in guard]
    confirmed.sort(key=lambda r:(r["launch_utc"][:4]>"2018",sha256(f"next-preview-26Dec:{r['native_id']}".encode()).digest()))
    with opt.output.open("w") as file:
        for row in confirmed[:opt.count]:
            print(json.dumps(row,ensure_ascii=True),file=file)
    print(json.dumps({"eligible":len(confirmed),"early_eligible":sum(row["launch_utc"][:4]<="2018" for row in confirmed),
                      "selected":min(opt.count,len(confirmed))}))

if __name__=="__main__":
    main()
