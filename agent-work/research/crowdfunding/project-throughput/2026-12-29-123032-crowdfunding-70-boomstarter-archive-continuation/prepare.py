"""Find new WARC copies for unfinished Boomstarter projects, with exact route and ID joins."""
import argparse
from collections import defaultdict, Counter
import gzip
import json
from pathlib import Path
from urllib.parse import urlsplit
from native_archive import route
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--lookahead", action="store_true", help="Save the unused next positions without editing this pass")
parser.add_argument("--known-only", action="store_true", help="Extend only the confirmed launch queue")
args = parser.parse_args()
root=Path(__file__).parent
before=Path("batch116")
paths=[Path(f"batch{x}") for x in (108,110,111,113,115,116)]
def rows(p):
    op=gzip.open if p.suffix==".gz" else open
    with op(p,"rt") as source:
        yield from map(json.loads,source)
def save(p,rr):
    with p.open("w") as out:
        for r in rr: print(json.dumps(r,ensure_ascii=False),file=out)
open_ids=set(json.loads((before/"next-native-ids.json").read_text()))
past_credits=set()
for b, name in [(77,"credit-ids.json")]+[(b,"credited-ids.json") for b in (77,79,80,81,82,83,88,93,99,102,108,110,111,113,115,116)]:
    past_credits.update(json.loads(Path(f"batch{b}",name).read_text()))
assert len(past_credits)==8789 and not past_credits & open_ids
roster={r["native_id"]:r for r in rows(before/"adjudication-roster.ndjson")}
for b in (116,):
    for r in rows(Path(f"batch{b}/successful-native-join.ndjson")):
        roster[r["native_id"]]=r
    for r in rows(Path(f"batch{b}/new-population.ndjson")):
        roster[r["native_id"]]=dict(r,cohort="new_named_fixed_deadline_launch",
            current_hold="creator_short_text_insufficient_or_conflicting",creator_frames=[],
            population_url=r["creditless_archived_original_ref"],population_source=r["population_membership"],
            population_outcome=r["outcome_evidence"],population_launch_proof="direct archived native project with final dated below-goal status")
assert open_ids <= roster.keys()
roster={i:r for i,r in roster.items() if i in open_ids}
if not args.lookahead:
    save(root/"adjudication-roster.ndjson",(roster[i] for i in sorted(open_ids)))
old_status=json.loads((before/"merge-audit.json").read_text())["explicit_open_reasons"]
prior_alias=set()
for l in (before/"alias-blocks.tsv").read_text().splitlines():
    p=l.split("\t")
    prior_alias.update((int(p[0]),int(p[2])))
pending={}
for p in sorted(Path("batch70").glob("*221030*boomstarter-original-holds*.ndjson.gz")):
    for r in rows(p):
        i=r["native_id"]
        if (i not in past_credits|open_ids and r["reason"]=="independent_bounded_scope_evidence_insufficient"
                and r.get("positive_launch_witness") and r.get("outcome_evidence") in ("unknown","successful")):
            pending[i]=dict(r,known_cohort_file=p.name)
routes=defaultdict(set)
for x in [*roster.values(),*pending.values()]:
    if key:=route(x["canonical_url"]):
        routes[key].add(x["native_id"])
seen=set()
for base in paths:
    for name in ("originals.ndjson","success-originals.ndjson"):
        p=base/name
        if p.exists():
            for r in rows(p):
                if r.get("transport")=="response" or base.name in {"batch115","batch116"}:
                    seen.add((r["expected_native_id"],r["capture_timestamp"],r["filename"],str(r["offset"])))
existing = {}
for group in ("original", "success"):
    positions = root / f"{group}-index" / "positions.ndjson"
    existing[group] = list(rows(positions)) if positions.exists() else []
for selected in existing.values():
    for record in selected:
        seen.add((record["expected_native_id"], record["capture_timestamp"], record["filename"], str(record["offset"])))
best=defaultdict(list)
for path in sorted([*paths[0].glob("boom-index/*.ndjson"),*paths[1].glob("boom-index/*.ndjson"),*paths[3].glob("future-index/*.ndjson"),*paths[5].glob("future-index/*.ndjson"),*paths[5].glob("future-index-retry/*.ndjson"),*root.glob("future-index/*.ndjson"),*root.glob("future-index-retry/*.ndjson")]):
    for r in rows(path):
        url=urlsplit(r["url"])
        if url.query or url.fragment or r.get("mime-detected",r.get("mime")) not in ("text/html","application/xhtml+xml"):
            continue
        key=route(r["url"])
        if not key or len(routes[key])!=1 or str(r.get("status"))!="200":
            continue
        i=next(iter(routes[key]))
        if i not in (open_ids|pending.keys()) or i in prior_alias:
            continue
        if i in pending and r["capture_timestamp"][:8]>"20250924":
            continue
        capture=(i,r["capture_timestamp"],r["filename"],str(r["offset"]))
        if capture not in seen:
            best[i].append(dict(r,expected_native_id=i,route=key))
            seen.add(capture)
def merit(r):
    # Later independent copies are likelier to preserve a closed funding panel.
    return (r["capture_timestamp"][:6],int(r["length"]))
picked={i:max(rr,key=merit) for i,rr in best.items()}
a={k:[r for i,r in picked.items() if i in group] for k,group in (("original",open_ids),("success",pending.keys()))}
if args.lookahead:
    reviewed = set(json.loads((root / "credited-ids.json").read_text()))
    still_open = set(json.loads((root / "next-native-ids.json").read_text()))
    recovered = {row["native_id"] for row in rows(root / "successful-native-join.ndjson")}
    recovered.update(row["native_id"] for row in rows(root / "new-population.ndjson"))
    followup = {"known": [], "membership_unresolved": []}
    for rr in a.values():
        for row in rr:
            native = row["expected_native_id"]
            if native in reviewed:
                continue
            if native in still_open:
                followup["known"].append(row)
            elif native not in recovered:
                followup["membership_unresolved"].append(row)
    for group, records in followup.items():
        save(root / f"unused-{group}.ndjson", records)
    print({k:len(v) for k,v in followup.items()})
    raise SystemExit()
if args.known_only:
    a["success"]=[]
for k,rr in a.items():
    combined = existing[k] + rr
    save(root/f"{k}-index"/"positions.ndjson",combined)
    save(root/f"{k}-roster.ndjson",({"route":r["route"],"native_id":r["expected_native_id"]} for r in combined))
success_ids = {r["expected_native_id"] for r in existing["success"] + a["success"]}
save(root/"success-input.ndjson",(pending[i] for i in sorted(success_ids)))
audit={"known_open_ids":len(open_ids),"unresolved_identity_membership":len(pending),"prior_route_alias_ids":len(prior_alias),
    "next_positions":{k:len(v) for k,v in a.items()},"selected_positions":{k:len(existing[k])+len(rr) for k,rr in a.items()},"contributing_collections":dict(Counter(r["collection"] for k,rr in a.items() for r in existing[k]+rr))}
(root/"selection.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
