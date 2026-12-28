"""Reconcile publisher-adjudicated campaigns to named Kickstarter launches in a retained frame."""
from hashlib import file_digest
from pathlib import Path
import gzip
import json
import sys

local, source=map(Path,sys.argv[1:])
cases=json.loads((local/"kickstarter-publisher-cases.json").read_text())
with gzip.open(local/"prior-replay-cache.json.gz","rt") as s:
    data=json.load(s)
with gzip.open(local/"legacy-credited-native.json.gz","rt") as s:
    credited={str(v) for v in json.load(s)}
credited.update(str(n) for p,n in data["native_keys"] if p=="Kickstarter")
inventory={year:set(values) for year,values in data["named_population"].items()}
seen=set()
with (local/"stocked-publisher-scope-decisions.ndjson").open("w") as result:
    for position,line in enumerate(source.open(),1):
        row=json.loads(line)
        native=str(row["native_id"])
        if native not in cases:
            continue
        case=cases[native]
        assert native not in seen and row["canonical_url"]==case["campaign"] and row["title"]==case["title"]
        assert native not in credited and native in inventory[row["launch_utc"][:4]]
        assert row["original_frame"] and row["original_frame_row"]
        seen.add(native)
        fields=("platform","native_id","canonical_url","launch_utc","title","source_capture","source_line",
                "source_row_in_line","original_frame","original_frame_row")
        print(json.dumps({**{k:row.get(k) for k in fields},"retained_source_row":position,
                          "rule":"publisher_adjudicated_"+case["classification"],"verdict":"excluded",
                          "scope_evidence":case},ensure_ascii=False),file=result)
assert seen==cases.keys()
with source.open("rb") as s:
    signature=file_digest(s,"sha256").hexdigest()
(local/"stocked-publisher-scope-audit.json").write_text(json.dumps({
    "matches":len(seen),"input":str(source),"input_sha256":signature,
    "case_file":"kickstarter-publisher-cases.json"},indent=2)+"\n")
