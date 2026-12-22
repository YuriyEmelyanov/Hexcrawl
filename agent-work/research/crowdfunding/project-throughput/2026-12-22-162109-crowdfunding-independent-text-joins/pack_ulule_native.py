"""Pack exact public search fields fetched during the run, preserving offsets and response values."""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("start",type=int)
    parser.add_argument("end",type=int)
    args=parser.parse_args()
    base=Path("/workspace/shared")
    pages=[]
    if args.start==0:
        pages.extend(json.loads((base/"ulule-public-catalogue-2026-12-22-offsets-0-179.json").read_text()))
    for index in range(max(args.start,240),args.end+1,60):
        name=base/f"ulule-public-catalogue-2026-12-22-offset-{index}.json"
        page=json.loads(name.read_text())
        if page["meta"]["offset"] != index:raise ValueError(f"Wrong catalogue offset in {name}")
        pages.append(page)
    expected=list(range(args.start,args.end+1,60))
    actual=[page["meta"]["offset"] for page in pages]
    if expected!=actual:raise ValueError(f"Expected page offsets {expected}; received {actual}")
    candidates=[(p["meta"]["offset"],r) for p in pages for r in p["projects"]]
    if len(candidates)!=len(pages)*60 or len({r["id"] for _,r in candidates})!=len(candidates):
        raise ValueError("The catalogue slice has missing or repeated native IDs")
    raw=json.dumps(pages,ensure_ascii=False,separators=(",",":")).encode()
    burned=gzip.compress(raw,compresslevel=9,mtime=0)
    print(json.dumps({"encoding":"gzip","gzip_sha256":hashlib.sha256(burned).hexdigest(),
      "plain_sha256":hashlib.sha256(raw).hexdigest(),"bytes":len(burned),
      "base64":base64.b64encode(burned).decode()}))

if __name__=="__main__":
    main()
