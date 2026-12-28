"""Join the CDX route list to locally stocked native metadata after historical replay."""
from collections import defaultdict, Counter
from datetime import datetime, timezone
import csv
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

from kickstarter_wayback import index_rows,project_url
from reconcile import replay

root,work,previous=map(Path,sys.argv[1:4])
stock=work.parent
source_files=[stock/"next28/guarded-input.ndjson",stock/"next39/archive/variant-screen-input.ndjson"]
archives=sorted((stock/"next39/inputs").glob("*.json.gz"))
archive_refs=[p.name for p in archives]
urls={project_url(r["original_url"]) for f in (work/"cdx").glob("ks-description-cdx-*.json") for r in index_rows(f)}
matches=defaultdict(set)
source_counts=Counter()
_,prior=replay(root,previous)
legacy=set(json.load(gzip.open(work/"legacy-credited-native.json.gz","rt")))
credited=legacy | {native for platform,native in prior if platform=="Kickstarter"}
used_format=work/"route-stock.ndjson"
route_fields={}
def add(url,native,source,title=None,launch=None,category=None):
    try:
        u=urlsplit(url)
        public=urlunsplit((u.scheme,u.netloc,u.path,"",""))
        route=project_url(public)
    except ValueError:
        return
    if route in urls and str(native).isdigit():
        matches[route].add(int(native))
        source_counts[source]+=1
        stamp=None
        if launch:
            try:
                stamp=(datetime.fromtimestamp(int(launch),timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                       if str(launch).isdigit() else str(launch).replace(" UTC","Z").replace(" ","T"))
            except (ValueError,TypeError,OSError,OverflowError):
                return
        values=route_fields.setdefault((route,int(native)),{"canonical_url":public,"native_id":int(native),
                                                            "inventory_witnesses":[]})
        witness={"title":title,"launch_utc":stamp,"source_category":category,"inventory_source":source}
        if title and stamp and witness not in values["inventory_witnesses"]:
            values["inventory_witnesses"].append(witness)

for source in source_files:
    for row in map(json.loads,source.open()):
        add(row["canonical_url"],row["native_id"],source.name,row.get("title"),row.get("launch_utc"),row.get("category"))
for path in archives:
    try:
        for record in map(json.loads,gzip.open(path,"rt")):
            data=record.get("data") or record
            if not isinstance(data,dict):
                continue
            for row in data.get("projects") or [data]:
                urls_field=row.get("urls")
                if not isinstance(urls_field,dict):
                    continue
                add((urls_field.get("web") or {}).get("project") or "",row.get("id"),path.name,
                    row.get("name"),row.get("launched_at"),(row.get("category") or {}).get("slug"))
    except (EOFError,json.JSONDecodeError):
        archive_refs.append(path.name+" (complete input rows only)")
with used_format.open("w") as out:
    for route,natives in matches.items():
        chosen=[*natives]
        if len(chosen)==1:
            row=route_fields[route,chosen[0]]
            row["previously_credited"]=chosen[0] in credited
            print(json.dumps(row),file=out)
    conflicts=[r for r in matches.values() if len(r)!=1]
print(json.dumps({"history_matches":sum(len(r)==1 and next(iter(r)) in credited for r in matches.values()),
                  "open_stable_routes":sum(len(r)==1 and next(iter(r)) not in credited for r in matches.values()),
                  "identity_conflicts":len(conflicts),"all_cdx_routes":len(urls),
                  "contributing_source_counts":dict(source_counts),"archives":archive_refs}))
