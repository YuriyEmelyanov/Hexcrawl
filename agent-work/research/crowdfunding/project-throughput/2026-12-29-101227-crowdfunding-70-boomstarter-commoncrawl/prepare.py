"""Reconcile current Boomstarter holds and confirmed older launches missing scope evidence."""
import base64
import gzip
import json
from collections import defaultdict
from pathlib import Path
from native_archive import route

root=Path(__file__).parent
before=Path("batch102")
holds=dict(json.loads(gzip.decompress(base64.b64decode((before/"open-status.json.gz.b64").read_bytes()))))
rows={x["native_id"]:x for x in map(json.loads,(before/"joined.ndjson").open()) if x["native_id"] in holds}
prior=set()
for stage,name in [(77,"credit-ids.json"),*((n,"credited-ids.json") for n in (77,79,80,81,82,83,88,93,99,102))]:
    ids=set(json.loads(Path(f"batch{stage}",name).read_text()))
    assert not prior & ids
    prior |= ids
assert len(prior)==7800
older_holds=set()
for p in Path("batch70").glob("*boomstarter-original-holds*.ndjson.gz"):
    with gzip.open(p,"rt") as f:
        older_holds.update(x["native_id"] for x in map(json.loads,f))
older={}
exact_routes=defaultdict(set)
for p in sorted(Path("batch77/source").glob("*disjoint-below-goal-launches-*.ndjson.gz")):
    with gzip.open(p,"rt") as f:
        for x in map(json.loads,f):
            ident=x["native_id"]
            assert ident not in older
            older[ident]=dict(x,population_file=p.name)
            canonical=route(x["canonical_url"])
            if canonical:
                exact_routes[canonical].add(ident)
assert len(older)==7216
creditless=older.keys()-prior-holds.keys()
reserve=creditless-older_holds
for ident in sorted(reserve):
    x=older[ident]
    canonical=route(x["canonical_url"])
    if not canonical or len(exact_routes[canonical])!=1 or not x.get("positive_launch_witness"):
        continue
    holds[ident]="creator_short_text_insufficient_or_conflicting"
    rows[ident]={
        "native_id":ident,"title":x["title"],"canonical_url":x["canonical_url"],
        "route":x.get("route"),"expected_route":canonical,"original_url":x.get("original_url"),
        "population_source":x["population_file"],"population_url":x["archive_url"],
        "population_outcome":x.get("outcome_evidence"),"population_launch_proof":x["positive_launch_witness"],
        "creator_frames":[{"title":x["title"],"pitch":x["pitch"]}] if x.get("pitch") else [],
        "cohort":"confirmed_below_goal_launch_without_previous_scope_credit",
    }
routes=defaultdict(set)
for ident,item in rows.items():
    for key in ("canonical_url","expected_route","route","original_url"):
        v=item.get(key)
        if v:
            c=route(v if "://" in v else "https://boomstarter.ru/projects/"+v)
            if c:
                routes[c].add(ident)
with (root/"direct-roster.ndjson").open("w") as out:
    for key,ids in sorted(routes.items()):
        if len(ids)==1:
            print(json.dumps({"route":key,"native_id":next(iter(ids))},ensure_ascii=False),file=out)
with (root/"adjudication-roster.ndjson").open("w") as out:
    for ident,row in sorted(rows.items()):
        print(json.dumps(dict(row,current_hold=holds[ident]),ensure_ascii=False),file=out)
(root/"cohorts.json").write_text(json.dumps({"exact_previous_credit":len(prior),
    "current_open":len(holds)-sum(i in rows and "cohort" in rows[i] for i in reserve),"known_below_goal":len(older),
    "outside_both_previous_credit_and_open":len(creditless),"reserve_excluded_by_past_hold":len(creditless&older_holds),
    "reserve_retained":sum(i in rows and "cohort" in rows[i] for i in reserve),
    "ambiguous_routes":sum(len(ids)>1 for ids in routes.values())},indent=2)+"\n")
