"""Cache immutable predecessor data for the bulk replay. The normal replay remains the fallback."""
import gzip
from pathlib import Path
import json
import sys

from inventory_retained_creator_stories import known_inventory
from reconcile import checkpoint_chain, read, record_identity, replay, route

repo, previous, local = map(Path, sys.argv[1:])
_, previous_keys = replay(repo, previous)
routes=set()
for _, checkpoint in checkpoint_chain(repo, previous):
    for ref in checkpoint.get("decision_refs", []):
        if not ref.endswith((".ndjson", ".ndjson.gz")):
            continue
        for row in read(repo/ref):
            key, url = record_identity(row,ref)
            r=route(key,url)
            if r[1]:
                routes.add(r)
population=known_inventory(repo, previous)
config=json.loads((local/"stage-config.json").read_text())
cache_path=local/"prior-replay-cache.json.gz"
with gzip.open(cache_path.with_suffix(".tmp"),"wt",compresslevel=3) as stream:
    json.dump({"previous":previous.as_posix(),"base":config["base"],
               "native_keys":list(previous_keys),"routes":sorted(routes),
               "named_population":{year:sorted(population[year]) for year in sorted(population)}},stream)
cache_path.with_suffix(".tmp").replace(cache_path)
print({"previous_keys":len(previous_keys),"routes":len(routes),
       "named_population":sum(map(len,population.values()))},flush=True)
