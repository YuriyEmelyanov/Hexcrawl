"""Preserve original decisions, distinct native records and exact resumable archive positions."""
import gzip
from collections import Counter
import json
from pathlib import Path
import sys
from time import sleep, time
from datetime import datetime

folder, prior, prior_local = map(Path, sys.argv[1:4])

def load(name,root=folder):
    return json.loads((root/name).read_text())

def save(name,value):
    (folder/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n")

def records(name):
    with (folder/name).open() as source:
        return list(map(json.loads,source))

cfg=load("stage-config.json")
directory=cfg["directory"]
previous=json.loads(prior.read_text())
audit=load("bulk-screen-audit.json")
selection=load("selection-audit.json")
attempts=records("warc-source-attempts.ndjson")
queued=records("overlap-cursor.ndjson")
attempted_routes={r["route"] for r in attempts}
unattempted=[r for r in queued if r["route"] not in attempted_routes]
assert len(attempts)==len(attempted_routes)==len(queued)-len(unattempted)
attempt_by_route={row["route"]:row for row in attempts}
temporary_errors=("HTTPError: HTTP Error 403:", "URLError:", "TimeoutError:")
retry=[
    {**row,"prior_transport_error":attempt_by_route[row["route"]]["error"]}
    for row in queued
    if row["route"] in attempt_by_route
    and (attempt_by_route[row["route"]]["error"] or "").startswith(temporary_errors)
]
queued_after=unattempted+records("unstarted-comparison-queue.ndjson")
fresh_dir=folder/"compare-untouched"
fresh_cutoff=datetime.fromisoformat(cfg["started"].replace("Z","+00:00")).timestamp()+53*60
while (fresh_dir/"overlap-cursor.ndjson").exists() and not (fresh_dir/"stock-route-crosswalk.json").exists() and time()<fresh_cutoff:
    sleep(2)
if not (fresh_dir/"stock-route-crosswalk.json").exists():
    independent_join=folder/"confirmed-early-comparison"
    if (independent_join/"ready.json").is_file():
        fresh_dir=independent_join
fresh_lookup=fresh_dir/"stock-route-crosswalk.json"
fresh_audit={}
fresh=[]
seen={r.get("frame_native_id") for r in queued+queued_after if r.get("frame_native_id")}
reserved_routes={r["route"] for r in queued+queued_after}
seen.update(r["native_id"] for r in attempts if r.get("native_id"))
if fresh_lookup.exists():
    statuses=json.loads(fresh_lookup.read_text())
    remaining_without_closed_alias = []
    skipped_closed_aliases = []
    inherited_open = set()
    for record in queued_after:
        hit = statuses.get(record["route"], {})
        if hit.get("status") == "already_credited":
            skipped_closed_aliases.append({
                "route": record["route"], "timestamp": record["timestamp"],
                "collection": record["collection"], **hit,
            })
            continue
        key = hit.get("native_id") if hit.get("status") == "identified_open" else record.get("frame_native_id")
        if key and (key in inherited_open or key in seen and key != record.get("frame_native_id")):
            continue
        if key:
            inherited_open.add(key)
            seen.add(key)
        remaining_without_closed_alias.append({**record, "frame_native_id":key})
    queued_after = remaining_without_closed_alias
    with (fresh_dir/"overlap-cursor.ndjson").open() as stream:
        for record in map(json.loads,stream):
            match=statuses.get(record["route"],{})
            native=match.get("native_id") or record.get("frame_native_id")
            if (match.get("status") in {"already_credited","native_route_conflict"}
                    or native in seen or record["route"] in reserved_routes):
                continue
            fresh.append({**record,"frame_native_id":native})
            if native:
                seen.add(native)
    fresh.sort(key=lambda r:(not bool(r["frame_native_id"]),r["suffix"]!="description",r["route"]))
    fresh_audit={"previously_queued_aliases_reconciled":len(skipped_closed_aliases),
                 "original_routing":load("fresh-routing-audit.json",fresh_dir),
                 "catalog_join":load("primary-stock-route-audit.json",fresh_dir),
                 "fresh_after_join":len(fresh),
                 "fresh_exact_native_hints":sum(bool(r.get("frame_native_id")) for r in fresh)}
    save("fresh-source-reconciliation.json",fresh_audit)
pieces={}

def shards(label,rows,step):
    refs=[]
    for offset in range(0,len(rows),step):
        path=folder/f"{label}-{offset:05d}.ndjson.gz"
        text="".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows[offset:offset+step])
        path.write_bytes(gzip.compress(text.encode(),mtime=0))
        refs.append(f"{directory}/{path.name}")
    pieces[label]={"rows":len(rows),"refs":refs}

for label,size in (("warc-source-attempts",600),("regional-candidate-triage",350)):
    shards(label,records(label+".ndjson"),size)
new_population = records("population-novel.ndjson")
if (folder/"supplemental-original-population.ndjson").exists():
    new_population.extend(records("supplemental-original-population.ndjson"))
distinct_population = {(r["platform"],str(r["native_id"])):r for r in new_population}
shards("population-novel",list(distinct_population.values()),450)
if fresh_lookup.exists():
    shards("previously-credited-route-aliases",skipped_closed_aliases,1450)
shards("analyzed-priority-warc", [r for r in queued if r["route"] in attempted_routes],1500)
shards("temporarily-unavailable-warc",retry,1450)
exact = [row for row in fresh if row.get("frame_native_id")]
unmatched = [row for row in fresh if not row.get("frame_native_id")]
shards("next-priority-warc", exact + queued_after + unmatched,1450)

unjoined_dir = folder / "compare-untouched"
unjoined_audit = unjoined_dir / "fresh-routing-audit.json"
unjoined_rows = []
if not fresh_lookup.exists() and unjoined_audit.is_file():
    routing = json.loads(unjoined_audit.read_text())
    with (unjoined_dir / "overlap-cursor.ndjson").open() as source:
        unjoined_rows = [row for row in map(json.loads, source) if row["route"] not in reserved_routes]
    shards("next-unjoined-index", unjoined_rows, 1450)
    save("next-unjoined-index-audit.json", routing)

pop=pieces["population-novel"]["rows"]
if pop:
    ks=next(r for r in previous["platform_coverage"] if r["platform"]=="Kickstarter")
    save("population-update.json",{"adjustment":pop,"platforms":{"Kickstarter":{"previous_minimum":ks["minimum_known"],
        "new_minimum":ks["minimum_known"]+pop,"new_launch_identity_refs":pieces["population-novel"]["refs"],
        "new_native_launches_by_year":dict(sorted(Counter(r["launch_utc"][:4] for r in distinct_population.values()).items())),
        "comparison":"Exact original campaign IDs and launch dates against named population. Unkeyed years and conflicting route matches stay held."}}})
parent=load("public-warc-cursor.json",prior_local)
waves=[json.loads(path.read_text()) for path in sorted(folder.glob("original-warcs-*-transport.json"))]
cursor={"source_queue_positions_attempted":{"source_ranges":waves,"fetched_archived_records":len(attempts),
         "of_selected":selection["selected"]},"next_queue_count":pieces["next-priority-warc"]["rows"],
         "remaining_unopened_distinct_routes":len(queued_after)+len(fresh),
         "fresh_next_source_audit":fresh_audit,
         "remaining_selected_but_unopened":len(unattempted),
         "next_unjoined_archive_routes":len(unjoined_rows),
         "retryable_source_routes":len(retry),
         "retry_queue_order":"Try unopened routes first. Retry separately logged transport failures when original access recovers.",
         "additional_exact_hints_from_full_comparison":fresh_audit.get("fresh_exact_native_hints",0),
         "remaining_with_exact_joined_native_hint":sum(bool(r.get("frame_native_id")) for r in queued_after+fresh),
         "comparison_after_stock_route_join":parent["comparison_after_stock_route_join"],
         "comparison_with_exact_native_hint":parent["comparison_with_exact_native_hint"],
         "original_comparison_index_ref":parent["original_comparison_index_ref"],
         "transport_and_next_refs":pieces}
save("public-warc-cursor.json",cursor)
checks={"next":cursor,"evidence_validation":{"original_kickstarter":audit["transport"]}}
if (folder/"regional-review.json").exists():
    checks["regional_candidate_provenance"]=f"{directory}/regional-review.json"
for name,label in (
    ("retained-expense-audit.json","retained_common_crawl_offers"),
    ("retained-wayback-offer-audit.json","retained_wayback_offers"),
    ("original-boomstarter-creator-audit.json","boomstarter_original_offers"),
    ("planeta-archive-audit.json","planeta_archive_test"),
):
    if (folder/name).exists():
        checks["evidence_validation"][label]=f"{directory}/{name}"
save("material-checks.json",checks)
print(json.dumps(cursor,ensure_ascii=False),flush=True)
