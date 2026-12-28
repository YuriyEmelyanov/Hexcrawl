"""Credit new creator product and reward evidence from the largest retained creator-body archive."""
from collections import Counter, defaultdict
from hashlib import file_digest
import gzip
import json
from pathlib import Path
import sys
from retained_original_pledged_devices import decide as expense

folder,source=map(Path,sys.argv[1:])
cfg=json.loads((folder/"stage-config.json").read_text())
with gzip.open(folder/"prior-replay-cache.json.gz","rt") as stream:
    cache=json.load(stream)
assert (cache["previous"],cache["base"])==(cfg["previous"],cfg["base"])
reviewed={str(n) for p,n in cache["native_keys"] if p=="Kickstarter"}
with gzip.open(folder/"legacy-credited-native.json.gz","rt") as stream:
    reviewed.update(str(n) for n in json.load(stream))
census={year:set(ids) for year,ids in cache["named_population"].items()}
counts=Counter()
proofs=defaultdict(list)
routes=defaultdict(set)
risk=defaultdict(set)
with source.open() as stream:
    for position,line in enumerate(stream,1):
        row=json.loads(line)
        native=str(row.get("native_id") or "")
        if not native or native in reviewed:
            continue
        year=(row.get("launch_utc") or "")[:4]
        if native not in census.get(year,set()):
            continue
        if not all(row.get(field) for field in ("canonical_url","source_sha256","archive_url","prior_source_checkpoint","retained_local_row")):
            continue
        counts["eligible_native_rows"]+=1
        key=row["canonical_url"].rstrip("/").lower()
        routes[key].add(native)
        facts=expense(row)
        risk[native].add((key,row["launch_utc"],facts["rule"] if facts else None))
        if facts:
            counts["candidate_rows"]+=1
            keep=("platform","native_id","canonical_url","title","launch_utc","archive_url","source_sha256",
                  "original_url","cdx_digest","capture","prior_source_checkpoint","retained_local_row")
            proofs[native].append({**{k:row[k] for k in keep},**facts,"original_retained_row":position})
with (folder/"retained-original-expense-decisions.ndjson").open("w") as stream:
    for native,candidates in proofs.items():
        key=candidates[0]["canonical_url"].rstrip("/").lower()
        if len(risk[native])!=1 or len(routes[key])!=1:
            counts["conflicting_alternates"]+=1
            continue
        record=candidates[0]
        print(json.dumps(record,ensure_ascii=False),file=stream)
        counts["accepted"]+=1
with source.open("rb") as stream:
    digest=file_digest(stream,"sha256").hexdigest()
(folder/"retained-expense-audit.json").write_text(json.dumps({"input":str(source),"input_sha256":digest,"counts":counts},indent=2)+"\n")
print(counts,flush=True)
