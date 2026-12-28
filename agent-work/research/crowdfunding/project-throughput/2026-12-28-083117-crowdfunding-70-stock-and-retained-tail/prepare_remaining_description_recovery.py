"""Reconcile saved blank-story campaigns against exact prior retries and credited native IDs."""
import argparse
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlsplit

from reconcile import replay

def route(url):
    return urlsplit(url).path.rstrip("/").removesuffix("/description")

def identity(row):
    return route(row["original_url"]), row["capture"], row["expected_capture_sha256"]

def records(path):
    with path.open() as stream:
        return list(map(json.loads,stream))

def emit(path, rows):
    with path.open("w") as stream:
        for record in rows:
            print(json.dumps(record,ensure_ascii=False),file=stream)

def prepare(repo, checkpoint, stock_root, target, retries):
    checkpoint_body=json.loads((repo/checkpoint).read_text())
    _, credited = replay(repo,checkpoint)
    excluded = {native for platform,native in credited if platform=="Kickstarter"}
    with gzip.open(target/"legacy-credited-native.json.gz","rt") as stream:
        excluded.update(json.load(stream))
    baseline_queue=records(stock_root/"legacy-archive-queue.ndjson")
    original_index={route(r["canonical_url"]):r for r in records(stock_root/"legacy-route-stock.ndjson")}
    assert len(baseline_queue)==len(original_index)==len({identity(r) for r in baseline_queue})
    earlier={}
    published_sources={}
    for path in retries:
        ids = {identity(r) for r in records(path) if r.get("expected_capture_sha256")}
        earlier.update({key:str(path) for key in ids})
        published_sources[str(path)] = {
            "checkpoint":json.loads(path.with_name("summary.json").read_text())["checkpoint_ref"],
            "sha256":sha256(path.read_bytes()).hexdigest(),"retry_keys":len(ids)}
    ready, held = [],[]
    for row in baseline_queue:
        key = identity(row)
        if key in earlier:
            held.append({**row,"reason":"exact_original_digest_retry_already_done","earlier_ledger":earlier[key]})
        elif row["frame_native_id"] in excluded:
            held.append({**row,"reason":"same_native_campaign_already_decided"})
        else:
            ready.append(row)
    keys={route(row["original_url"]) for row in ready}
    stock=[r for k,r in original_index.items() if k in keys]
    assert len(stock)==len(keys)==len(ready)
    emit(target/"archive-queue.ndjson",ready)
    emit(target/"route-stock.ndjson",stock)
    if held:
        archive=gzip.compress(("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in held)).encode(),mtime=0)
        (target/"prequeue-held-00000.ndjson.gz").write_bytes(archive)
    out={"prejoin_indexed_routes":len(baseline_queue),"ready_new_routes":len(ready),"stock_matched":len(ready),
         "direct_original_identity":0,"held_before_retrieval":dict(Counter(r["reason"] for r in held)),
         "prequeue_hold_refs":["prequeue-held-00000.ndjson.gz"] if held else [],
         "known_native_replay_checkpoint":str(checkpoint),"launch_base_known":checkpoint_body["project_throughput"]["known_unique"],
         "archive_source_cursor":json.loads((stock_root/"legacy-cursor-comparison.json").read_text())["original_queue_ref"],
         "original_queue_sources":json.loads((stock_root/"legacy-preflight-audit.json").read_text())["source_row_refs"],
         "exact_preceding_retry_ledgers":published_sources,
         "source_selection":"Replay only unattempted original digests using exact campaign ID and original blank-description witnesses.",
         "recovery_file_guide":"js-full-description is parsed. Require the exact archived body checksum before reading any reconstructed story."}
    (target/"archive-queue-audit.json").write_text(json.dumps(out,indent=2)+"\n")
    print(json.dumps({key:out[key] for key in ("prejoin_indexed_routes","ready_new_routes","held_before_retrieval")}))

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo",type=Path)
    cli.add_argument("checkpoint",type=Path)
    cli.add_argument("stock_root",type=Path)
    cli.add_argument("target",type=Path)
    cli.add_argument("retry_ledgers",nargs="+",type=Path)
    args=cli.parse_args()
    prepare(args.repo,args.checkpoint,args.stock_root,args.target,args.retry_ledgers)
