"""Prioritize readable original captures with a cross-archive native replay."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit
import sys

from kickstarter_wayback import project_url
from reconcile import replay

previous, output, checkpoint = map(Path, sys.argv[1:4])
repo=Path("batch70/repo")
_, prior=replay(repo,checkpoint)
legacy=set(json.load(gzip.open(output/"legacy-credited-native.json.gz","rt")))
credited=legacy|{native for platform,native in prior if platform=="Kickstarter"}
prior_rows = list(map(json.loads, (previous/"source-attempts.ndjson").open()))
prior_routes = {project_url(r["original_url"]) for r in prior_rows}
reserve = {}
for row in map(json.loads,(previous/"unjoined-cdx-index.ndjson").open()):
    route=project_url(row["original_url"])
    assert route and route not in prior_routes and row["frame_native_id"] is None and route not in reserve, row
    reserve[route]=row
yield_order = {2015:0,2012:1,2011:2,2010:3,2017:4,2016:5,2018:6}
memberships=defaultdict(set)
witnesses=defaultdict(list)
routes_by_native=defaultdict(set)
sources=[]
for path in (Path("batch70/next28/guarded-input.ndjson"),Path("batch70/next39/archive/variant-screen-input.ndjson")):
    digest=hashlib.sha256()
    matches=0
    with path.open("rb") as f:
        for index,line in enumerate(f,1):
            digest.update(line)
            row=json.loads(line)
            parsed=urlsplit(row.get("canonical_url") or "")
            clean_url=urlunsplit((parsed.scheme,parsed.netloc,parsed.path,"",""))
            route=project_url(clean_url)
            native=row["native_id"]
            if route not in reserve or not isinstance(native,int):
                continue
            matches+=1
            memberships[route].add(native)
            routes_by_native[native].add(route)
            stamp=row.get("launch_utc")
            if not stamp or not row.get("title"):
                continue
            if re.sub(r"\D","",stamp[:19])>reserve[route]["capture"]:
                continue
            witnesses[(route,native)].append({
                "title":row["title"],"launch_utc":stamp,"canonical_url":clean_url,
                "source_category":row.get("category"),"inventory_source":row.get("source_capture"),
                "source_line":row.get("source_line"),"source_row_in_line":row.get("source_row_in_line"),
                "retained_input":path.name,"retained_input_line":index
            })
    sources.append({"retained_input":path.name,"matching_rows":matches,"sha256":digest.hexdigest()})
queue=[]
stock=[]
held=[]
for route,row in reserve.items():
    ids=memberships[route]
    if len(ids)>1:
        held.append({**row,"reason":"canonical_route_conflicting_stock_native_ids","native_ids":sorted(ids)})
        continue
    native=next(iter(ids)) if ids else None
    if native in credited:
        previous_credit=prior.get(("Kickstarter",native))
        held.append({**row,"reason":"exact_route_and_previously_credited_native","native_id":native,
                     "credit_ledger":previous_credit[0] if previous_credit else "legacy-credited-native.json.gz",
                     "credit_row":previous_credit[1] if previous_credit else None})
        continue
    if native is not None and len(routes_by_native[native])>1:
        held.append({**row,"reason":"unverified_native_route_alias","native_id":native,
                     "other_route_paths":sorted(routes_by_native[native]-{route})})
        continue
    source_rows=witnesses[route,native]
    if source_rows:
        dates={datetime.fromisoformat(x["launch_utc"]).date() for x in source_rows}
        if len(dates)!=1:
            held.append({**row,"reason":"conflicting_metadata_launch_dates","native_id":native})
            continue
        queue.append({**row,"frame_native_id":native})
        stock.append({"native_id":native,"canonical_url":row["original_url"],
                      "inventory_witnesses":source_rows,"previously_credited":False})
    else:
        queue.append({**row,"native_identity_mode":"first_party_archive_payload_required"})
queue.sort(key=lambda r:(yield_order[int(r["capture"][:4])],r["frame_native_id"] is None,r["capture"],r["original_url"]))
assert len({project_url(r["original_url"]) for r in queue+held})==len(queue)+len(held)==len(reserve)

def dump(name, rows):
    (output/(name+".ndjson")).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))

dump("archive-queue",queue)
dump("route-stock",stock)
for name in ("unjoined-cdx-index","pending-native-join","next-capture-queue","next-route-stock"):
    dump(name,[])
refs=[]
for offset in range(0,len(held),1800):
    path=output/f"prequeue-held-{offset:05d}.ndjson.gz"
    text="".join(json.dumps(r,ensure_ascii=False)+"\n" for r in held[offset:offset+1800])
    path.write_bytes(gzip.compress(text.encode(),mtime=0))
    refs.append(path.name)
audit={"ready_new_routes":len(queue),"prejoin_indexed_routes":len(reserve),"stock_matched":len(stock),
       "direct_original_identity":len(queue)-len(stock),"prior_source_attempt_routes":len(prior_routes),
       "known_native_replay_checkpoint":checkpoint.as_posix(),"held_before_retrieval":dict(Counter(r["reason"] for r in held)),
       "prequeue_hold_refs":refs,"local_native_metadata_matches":sources,
       "captures_by_snapshot_year":dict(sorted(Counter(row["capture"][:4] for row in queue).items())),
       "source_selection":"Start with surviving 2015 and early 2012 windows based on preceding archive text retrieval results. In each unjoined source require embedded Kickstarter native ID, canonical route, exact launch date and public launch witness.",
       "archive_source_cursor":"agent-work/research/crowdfunding/project-throughput/2026-12-28-063013-crowdfunding-70-kickstarter-retained-archive/next-source-comparison.json"}
(output/"archive-queue-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
