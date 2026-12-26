"""Find new Gamefound decisions in the native 2025–26 archive with dated launches."""
import gzip
import json
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
root = Path(sys.argv[1])
batch = root/"project-throughput/2026-12-20-212016-kickstarter-continuation-gamefound-2024-2026-native-archive-b"
source = batch/"gamefound-pass-all-withheld.json.gz"
original = json.load(gzip.open(source))
guard_ids=set()
guard_routes=set()
def route(value):
    path=urlsplit(value).path.strip("/").split("/")
    if len(path)>3 and path[1]=="projects":
        path=path[1:]
    return "/"+"/".join(path[:3]).lower() if len(path)>=3 and path[0]=="projects" else ""
def guard(obj, gamefound=False):
    if isinstance(obj, dict):
        from_platform = gamefound or str(obj.get("platform","")).lower()=="gamefound"
        for key in ("canonical_url","campaign_url","source_url","url","native_route","verified_first_party_route","project_url"):
            address=obj.get(key)
            if isinstance(address,str) and (from_platform or "gamefound.com" in address):
                if r:=route(address):
                    guard_routes.add(r)
                    from_platform=True
        if from_platform:
            for key in ("native_id","project_id","id","projectID"):
                n=str(obj.get(key,""))
                if n.isdigit(): guard_ids.add(int(n))
        for value in obj.values():
            if isinstance(value,(dict,list)): guard(value,from_platform)
    if isinstance(obj, list):
        for value in obj:
            if isinstance(value,(dict,list)): guard(value,gamefound)
for path in sorted(root.rglob("*")):
    if path.suffix not in {".json",".ndjson"}: continue
    if not re.search(r"decisions|verdict|reviewed|included|\.ndjson$",path.name,re.I): continue
    dat=path.read_text()
    if "gamefound" not in dat.lower(): continue
    if path.suffix==".json":
        guard(json.loads(dat),bool(re.search("gamefound",path.name,re.I) and re.search("(decisions|verdicts)",path.name)))
    else:
        for line in dat.strip("\n").split("\n"):
            if line: guard(json.loads(line),bool(re.search("gamefound",path.name,re.I)))
for path in root.rglob("*gamefound*.gz"):
    if "withheld" in path.name: continue
    dat=gzip.open(path,"rt").read()
    if path.name.endswith(".jsonl.gz"):
        for l in dat.strip("\n").split("\n"):
            guard(json.loads(l),True)
    else:
        guard(json.loads(dat),True)
for r in original:
    data=r.get("project") or {}
    if r["status"]!="U:no_dated_original_crowdfunding": continue
    n=data["projectID"]; url=r["native_route"]
    print(n, "guarded" if n in guard_ids or url in guard_routes else "fresh", url)
