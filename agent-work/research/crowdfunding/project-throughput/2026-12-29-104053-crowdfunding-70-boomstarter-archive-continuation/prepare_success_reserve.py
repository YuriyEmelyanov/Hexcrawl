"""Reconcile unresolved native launches against the dated successful-campaign floor."""
import argparse
from collections import defaultdict, Counter
import gzip
import json
from pathlib import Path
from native_archive import route
from urllib.parse import urlsplit

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("roots",nargs="+",type=Path)
args=parser.parse_args()
root=Path(__file__).parent
before=Path("batch108")
floor="20250924235959"
held=set(json.loads((before/"next-native-ids.json").read_text()))
prior=set()
for batch,name in [(77,"credit-ids.json"),*((b,"credited-ids.json") for b in (77,79,80,81,82,83,88,93,99,102,108))]:
    prior.update(json.loads(Path(f"batch{batch}",name).read_text()))
assert len(prior)==7967
all_routes=defaultdict(set)
eligible={}
for f in sorted(Path("batch70").glob("*221030*boomstarter-original-holds*.ndjson.gz")):
    with gzip.open(f,"rt") as source:
        for x in map(json.loads,source):
            ident=x["native_id"]
            canonical=route(x["canonical_url"])
            if not canonical:
                continue
            all_routes[canonical].add(ident)
            if (ident not in prior and ident not in held and x["reason"]=="independent_bounded_scope_evidence_insufficient"
                and x.get("positive_launch_witness") and x.get("outcome_evidence") in ("unknown","successful")):
                eligible[ident]=dict(x,known_cohort_file=f.name)
assert len(eligible)==1611
by_route={route(x["canonical_url"]):i for i,x in eligible.items() if len(all_routes[route(x["canonical_url"])])==1}
best={}
for directory in args.roots:
    for source in sorted(directory.glob("*.ndjson")):
        for r in map(json.loads,source.open()):
            url=urlsplit(r["url"])
            if url.query or url.fragment or r.get("mime-detected",r.get("mime")) not in {"text/html","application/xhtml+xml"}:
                continue
            canonical=route(r["url"])
            ident=by_route.get(canonical)
            if ident is None or r["capture_timestamp"]>floor or r.get("status")!="200":
                continue
            old=best.get(canonical)
            if old is None or (int(r["length"]),r["capture_timestamp"])>(int(old["length"]),old["capture_timestamp"]):
                best[canonical]=r
out=root/"success-index"
out.mkdir(exist_ok=True)
with (out/"bounded-snapshot-positions.ndjson").open("w") as f, (root/"success-roster.ndjson").open("w") as roster,      (root/"success-input.ndjson").open("w") as full:
    for canonical,row in sorted(best.items(),key=lambda kv:(eligible[by_route[kv[0]]]["outcome_evidence"]!="successful",-int(kv[1]["length"]),kv[0])):
        ident=by_route[canonical]
        print(json.dumps(row,ensure_ascii=False),file=f)
        print(json.dumps({"route":canonical,"native_id":ident},ensure_ascii=False),file=roster)
        print(json.dumps(eligible[ident],ensure_ascii=False),file=full)
audit={"eligible_prior_named_holds":len(eligible),"same_canonical_route_on_pre_2025_09_25_archive":len(best),
       "by_prior_archive_outcome":dict(Counter(eligible[by_route[x]]["outcome_evidence"] for x in best)),
       "population_ref":"agent-work/research/crowdfunding/project-throughput/2026-12-27-005108-crowdfunding-65/population-update.json",
       "source_cumulative_floor":2752,"source_cumulative_floor_date":"2025-09-24"}
(root/"success-reserve-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
