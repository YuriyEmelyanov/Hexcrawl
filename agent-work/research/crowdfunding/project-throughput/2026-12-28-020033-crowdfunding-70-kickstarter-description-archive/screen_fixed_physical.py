"""Audit previously unreviewed exact-title and creator-pitch physical offers."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path
import random
import re
import sys
from urllib.parse import urlsplit

from fixed_physical_scope import classify, normal, SCOPE, MIXED
from reconcile import replay, route

repo,target,previous=map(Path,sys.argv[1:4])
files=list(map(Path,sys.argv[4:]))
legacy=set(json.load(gzip.open(target/"legacy-credited-native.json.gz","rt")))
_,counted=replay(repo,previous)
closed=legacy | {native for platform,native in counted if platform=="Kickstarter"}
source_keys=("platform","native_id","title","launch_utc","canonical_url","category","subcategory",
             "source_capture","source_line","source_row_in_line","original_frame","original_frame_row",
             "original_row_collection")
records=defaultdict(list)
variants=defaultdict(set)
key_hits=set()
inputs=Counter()

def blocks(row):
    fields=[row.get(x) for x in ("title","pitch","blurb","profile_blurb")]
    fields.extend(row.get("alternate_offer_texts",[]))
    text=" ".join(normal(s) for s in fields if isinstance(s,str))
    return bool(SCOPE.search(text) or MIXED.search(text))

for source in files:
    with source.open() as f:
        for line in f:
            row=json.loads(line)
            if row["platform"]!="Kickstarter" or row["native_id"] in closed:
                continue
            key=row["native_id"]
            launch=row["launch_utc"]
            url=row["canonical_url"]
            u=urlsplit(url)
            if not (u.scheme in {"http","https"} and u.hostname in {"www.kickstarter.com","kickstarter.com"}
                    and not (u.query or u.fragment or u.username or u.password)):
                continue
            if not launch or not "2010-01-01"<=launch[:10]<"2026-12-04":
                continue
            rkey=route(("Kickstarter",key),url)
            if not rkey[1]:
                continue
            decision=classify(row)
            variants[key].add((rkey,launch[:10],blocks(row) if not decision else False))
            if decision:
                group,offer,proof=decision
                found={k:row[k] for k in source_keys if k in row}
                found.update(rule=group,offered_object=offer,corroborating_physical_detail=proof,
                             source_input=source.parent.name+"/"+source.name,
                             observed_creator_pitch=re.sub(r"https?://[^\s]+","[included URL omitted]",row.get("pitch") or row.get("blurb") or "",flags=re.I),
                             status="excluded_specific_physical_product")
                records[key].append(found)
            key_hits.add(key)
            inputs[source.parent.name+"/"+source.name]+=1

decisions=[]
duplicates=Counter()
for native,rows in records.items():
    if len({(p,d) for p,d,_ in variants[native]})>1:
        duplicates["route_or_day_conflict"]+=1
    elif any(flag for _,_,flag in variants[native]):
        duplicates["different_source_scope"]+=1
    elif len({r["rule"] for r in rows})>1:
        duplicates["different_source_formats"]+=1
    else:
        decisions.append(rows[0])

by_rule=defaultdict(list)
with (target/"kickstarter-fixed-physical-decisions.ndjson").open("w") as w:
    for row in decisions:
        by_rule[row["rule"]].append(row)
        print(json.dumps(row,ensure_ascii=False),file=w)
rnd=random.Random(5824)
audit={
    "reviewed_input_rows":dict(inputs),
    "native_unreviewed_input_count":len(key_hits),
    "held_for_incompatible_sources":dict(duplicates),
    "candidates":len(records),
    "rules":{rule:len(rs) for rule,rs in by_rule.items()},
    "quality_audit":{rule:rnd.sample(rs,min(35,len(rs))) for rule,rs in by_rule.items()}
}
(target/"fixed-physical-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print({k:v for k,v in audit.items() if k!="quality_audit"})
