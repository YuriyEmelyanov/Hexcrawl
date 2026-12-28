"""Reconcile a bounded published Kickstarter queue with original records and exclusion ledgers."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata

parser=argparse.ArgumentParser()
parser.add_argument("root",type=Path)
parser.add_argument("manifest",type=Path)
parser.add_argument("review",type=Path)
parser.add_argument("--flat",action="store_true")
args=parser.parse_args()
def path(ref):
    return args.root / (ref.replace("/","__") if args.flat else ref)

def data(ref):
    f=path(ref)
    if ref.endswith(".gz"):
        with gzip.open(f,"rt",encoding="utf-8") as handle: raw=handle.read()
    else:
        raw=f.read_text()
    if "ndjson" in ref:
        return [json.loads(l) for l in raw.splitlines() if l.strip()]
    return json.loads(raw)

def route(url):
    clean=re.sub(r"^https?://(?:www\.)?","",url.casefold())
    return clean.split("?")[0].split("#")[0].rstrip("/")

def name(title):
    title=unicodedata.normalize("NFC",title.casefold())
    title=re.sub(r"\b(?:relaunch\w*|cancelled|canceled)\b"," ",title)
    return " ".join(re.findall(r"[^\W_]+",title))

p=json.loads(args.manifest.read_text())
groups=json.loads(args.review.read_text())
selection={x:group for group,ids in groups.items() for x in ids}
assert len(selection)==sum(map(len,groups.values()))
prior=set(data(p["legacy_credits_ref"]))
credited_routes=set()
for ref in p["all_prior_decisions"]:
    raw=data(ref)
    if isinstance(raw,dict):raw=raw.get("decisions",raw.get("rows",[]))
    for item in raw:
        i=item[0] if isinstance(item,list) else item.get("native_id",item.get("project_id",item.get("id")))
        if str(i).isdigit():
            prior.add(int(i))
        if isinstance(item,dict):
            url=item.get("canonical_url") or item.get("project_url") or item.get("url") or ""
            if "kickstarter.com/projects/" in url:
                credited_routes.add(route(url))
refs={}
index=defaultdict(list)
routes=defaultdict(set)
titles=defaultdict(set)
slugs=defaultdict(set)
for ref in p["source_refs"]:
    refs[ref]=data(ref)
    for r in refs[ref]:
        i=int(r["native_id"])
        clean=route(r["canonical_url"])
        index[i].append(r)
        routes[clean].add(i)
        titles[name(r["title"])].add(i)
        slugs[clean.split("/")[-1]].add(i)
queue=data(p["published_uncredited_queue"])
seen=set()
decisions,held,remaining=[],[],[]
for i,ref,row,why in queue:
    assert i not in seen
    seen.add(i)
    if i not in selection:
        remaining.append((i,ref,row,why));continue
    r=refs[ref][row-1]
    clean=route(r["canonical_url"])
    day=datetime.fromisoformat(r["launch_utc"]).astimezone(timezone.utc)
    assert int(r["native_id"])==i and ref in p["source_refs"]
    reason=None
    if i in prior or clean in credited_routes:
        reason="previous_decision"
    elif not all(other["reason"] in p["allowed_recovery_reasons"] for other in index[i]):
        reason="other_identity_or_scope_hold"
    elif (any(len(x)>1 for x in (routes[clean],titles[name(r["title"])],slugs[clean.split("/")[-1]]))
          or any(route(o["canonical_url"])!=clean or o["launch_utc"]!=r["launch_utc"] for o in index[i])):
        reason="alias_or_launch_conflict"
    elif (not clean.startswith("kickstarter.com/projects/") or not 2010<=day.year<=2026
          or day>=datetime(2026,12,4,tzinfo=timezone.utc) or not r["pitch"].strip()):
        reason="insufficient_native_launch_or_copy"
    if reason:
        held.append({"native_id":i,"reason":reason})
        remaining.append((i,ref,row,reason))
        continue
    decisions.append({"platform":"Kickstarter","native_id":i,"disposition":"excluded",
        "rule":"explicit_creator_stated_deliverable_outside_regional_ttrpg","stated_scope":selection[i],
        "launch_utc":r["launch_utc"],"title":r["title"],"pitch":r["pitch"],"canonical_url":r["canonical_url"],
        "retained_record":{"path":ref,"row":row},"original_source":{"source_url":r.get("archive_url",r.get("source_url")),"hash":r.get("source_sha256"),"line":r.get("source_line"),"row_in_line":r.get("source_row_in_line")}})
assert set(selection).issubset(seen)
assert len(queue)==len(decisions)+len(remaining)
assert len(selection)==len(decisions)+len(held)
for filename,result in (("kickstarter-exact-decisions.ndjson",decisions),("kickstarter-exact-remaining.json",remaining),("kickstarter-exact-held.json",held)):
    target=args.manifest.parent/filename
    target.write_text(("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in result) if filename.endswith("ndjson")
         else json.dumps(result,ensure_ascii=False,indent=2)+"\n"))
print(json.dumps({"queue_size":len(queue),"prior_guard_native_ids":len(prior),"previous_remaining":len(remaining),
    "selected":len(selection),"verified":len(decisions),"holds":held,"by_year":Counter(r["launch_utc"][:4] for r in decisions)},indent=2))
