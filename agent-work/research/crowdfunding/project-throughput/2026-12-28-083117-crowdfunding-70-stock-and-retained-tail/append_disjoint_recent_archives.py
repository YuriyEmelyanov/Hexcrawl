"""Append public original routes not attempted by a later released checkpoint."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

from reconcile import replay
from kickstarter_wayback import project_url

def read(path):
    with path.open() as stream:
        return list(map(json.loads,stream))

def emit(path, rows):
    with path.open("w") as stream:
        for record in rows:
            print(json.dumps(record,ensure_ascii=False),file=stream)

def extend(repo, checkpoint, target, original, recent_ledgers):
    current=read(target/"archive-queue.ndjson")
    old=json.loads((target/"archive-queue-audit.json").read_text())
    _, credited = replay(repo,checkpoint)
    decided={native for platform,native in credited if platform=="Kickstarter"}
    current_routes={project_url(row["original_url"]) for row in current}
    stock={}
    for path in (original/"route-stock.ndjson",original/"next-route-stock.ndjson"):
        for record in read(path):
            route=project_url(record["canonical_url"])
            if route in stock and record["native_id"]!=stock[route]["native_id"]:
                stock[route]=None
            elif route not in stock:
                stock[route]=record
    seen={project_url(r["original_url"]) for p in recent_ledgers for r in read(p)}
    suggested=defaultdict(list)
    for artifact in ("untouched-captures","next-capture-queue","pending-native-join"):
        for record in read(original/(artifact+".ndjson")):
            if record.get("expected_capture_sha256"):
                continue
            suggested[project_url(record["original_url"])].append((artifact,record))
    additions, added_stock, counts = [], [], Counter()
    held_legacy={project_url(r["original_url"]) for r in read(target/"prior-original-queue.ndjson")}
    additional_id_routes=defaultdict(set)
    for route, options in suggested.items():
        native_stock=stock.get(route)
        if native_stock:
            additional_id_routes[native_stock["native_id"]].add(route)
    for route, options in sorted(suggested.items()):
        if not route or route in seen or route in current_routes or route in held_legacy:
            counts["previously_attempted_or_already_in_digest_queue"] += 1
            continue
        if route in stock and stock[route] is None:
            counts["conflicting_native_stock"] += 1
            continue
        native_stock=stock.get(route)
        if native_stock and (native_stock["native_id"] in decided or len(additional_id_routes[native_stock["native_id"]])>1):
            counts["already_decided_or_conflicting_native_route"] += 1
            continue
        origin, selected=max(options,key=lambda entry: (entry[1]["capture"],entry[1]["original_url"]))
        expected_frame=selected.get("frame_native_id")
        if expected_frame is not None and (not native_stock or expected_frame!=native_stock["native_id"]):
            counts["original_stock_witness_missing"] += 1
            continue
        record=dict(selected,source_cursor_slice=origin)
        record["frame_native_id"]=native_stock["native_id"] if native_stock else None
        record["native_identity_mode"]="original_stock_or_first_party_archive" if native_stock else "first_party_archive_payload_required"
        if native_stock:
            added_stock.append(native_stock)
        additions.append(record)
        counts["stock_joined" if native_stock else "requires_embedded_native_id"] += 1
    additions.sort(key=lambda row:(row["frame_native_id"] is None,row["capture"],row["original_url"]))
    # The first portion uses exact bodies. The independently rescued recent routes are a continuation.
    emit(target/"archive-queue.ndjson",current+additions)
    existing=read(target/"route-stock.ndjson")
    emit(target/"route-stock.ndjson",existing+added_stock)
    old.update(
        prejoin_indexed_routes=old["prejoin_indexed_routes"]+len(additions),
        ready_new_routes=len(current)+len(additions),
        stock_matched=len(existing)+len(added_stock),
        direct_original_identity=len(additions)-len(added_stock),
        additional_recent_source={
            "cursor":json.loads((original/"summary.json").read_text())["checkpoint_ref"].replace("summary.json","archive-cursor.json"),
            "indexed_unique_source_routes":len(suggested),"distinct_output_routes":len(additions),
            "source_checkpoints":[str(p) for p in recent_ledgers], "counts":dict(counts)
        })
    (target/"archive-queue-audit.json").write_text(json.dumps(old,indent=2)+"\n")
    print(json.dumps(old["additional_recent_source"]))

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo",type=Path)
    cli.add_argument("checkpoint",type=Path)
    cli.add_argument("target",type=Path)
    cli.add_argument("original",type=Path)
    cli.add_argument("recent_ledgers",nargs="+",type=Path)
    args=cli.parse_args()
    extend(args.repo,args.checkpoint,args.target,args.original,args.recent_ledgers)
