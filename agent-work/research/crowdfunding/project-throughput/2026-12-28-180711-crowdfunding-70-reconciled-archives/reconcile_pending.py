"""Remove native-key or verified route matches to all previously credited stages."""
import gzip
import json
from pathlib import Path
import sys
import reconcile

repo, checkpoint = map(Path, sys.argv[1:3])
cache_path=Path(__file__).with_name("prior-replay-cache.json.gz")
config_path=Path(__file__).with_name("stage-config.json")
cached=None
if cache_path.exists() and config_path.exists():
    with gzip.open(cache_path,"rt") as source:
        candidate=json.load(source)
    config=json.loads(config_path.read_text())
    if candidate["previous"]==checkpoint.as_posix() and candidate["base"]==config["base"]:
        cached=candidate
if cached:
    seen={tuple(key) for key in cached["native_keys"]}
    prior_routes={tuple(r) for r in cached["routes"]}
else:
    audit, accepted = reconcile.replay(repo, checkpoint)
    seen=set(accepted)
    prior_routes=set()
    for _, report in reconcile.checkpoint_chain(repo, checkpoint):
        for ref in report.get("decision_refs", []):
            if not ref.endswith((".ndjson",".ndjson.gz")):
                continue
            for row in reconcile.read(repo/ref):
                key, url = reconcile.record_identity(row,ref)
                route_key = reconcile.route(key,url)
                if route_key[1]:
                    prior_routes.add(route_key)
historical = Path(__file__).with_name("legacy-credited-native.json.gz")
seen.update(("Kickstarter", n) for n in json.load(gzip.open(historical,"rt")))
historic_other = historical.with_name("legacy-other-credited-native.json.gz")
if historic_other.exists():
    with gzip.open(historic_other,"rt") as source:
        for platform, natives in json.load(source).items():
            seen.update((platform,native) for native in natives)
candidate_routes = set()
proof = {}
for path in map(Path, sys.argv[3:]):
    accepted_rows, held_rows = [], []
    for line in path.open():
        row = json.loads(line)
        key, _ = reconcile.record_identity(row, path)
        route_key = reconcile.route(key, row["canonical_url"])
        if key in seen or route_key[1] and (route_key in candidate_routes or route_key in prior_routes):
            held_rows.append({"native_id": row["native_id"], "canonical_url": row["canonical_url"], "reason": "ID or route appears in the historical replay or earlier in this batch."})
            continue
        seen.add(key)
        if route_key[1]:
            candidate_routes.add(route_key)
        accepted_rows.append(row)
    path.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in accepted_rows))
    proof[path.name] = {"accepted":len(accepted_rows),"duplicate_matches":held_rows}
print(json.dumps(proof, ensure_ascii=False))
