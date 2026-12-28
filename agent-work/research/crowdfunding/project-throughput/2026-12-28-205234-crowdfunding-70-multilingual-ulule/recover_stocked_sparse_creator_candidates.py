"""Find earlier original captures for unresolved native IDs whose previous copies lacked creator text."""
from collections import Counter, defaultdict
from hashlib import file_digest
from pathlib import Path
from urllib.parse import urlsplit
import gzip
import json
import sys

workspace, local = map(Path, sys.argv[1:3])
with gzip.open(local/"prior-replay-cache.json.gz", "rt") as source:
    replay=json.load(source)
with gzip.open(local/"legacy-credited-native.json.gz", "rt") as source:
    credited={int(value) for value in json.load(source)}
credited.update(int(native) for platform,native in replay["native_keys"] if platform=="Kickstarter")
positioned=set()
for path in (local/"overlap-cursor.ndjson", local/"unstarted-comparison-queue.ndjson"):
    positioned.update(row["route"] for row in map(json.loads,path.open()))
input_frames={}
observed_capture=defaultdict(set)
remaining=defaultdict(set)
long=set()
queue_native=set()
for path in sorted(workspace.glob("next[0-9]*/original-warcs-*.ndjson")):
    if not path.parent.name.removeprefix("next").isdigit():
        continue
    counters=Counter()
    for row in map(json.loads,path.open()):
        route=row["route"]
        observed_capture[route].add((row["filename"],str(row["offset"]),str(row["length"])))
        native=row.get("native_id")
        if not native or native in credited:
            continue
        if route in positioned:
            queue_native.add(native)
            continue
        if len(row.get("story") or "")>=150:
            long.add(native)
        elif row["timestamp"][:6]>="201912":
            remaining[route].add(native)
            counters["previous_verified_sparse_copy"]+=1
    if counters:
        with path.open("rb") as source:
            input_frames[str(path)]={"sha256":file_digest(source,"sha256").hexdigest(),"counts":dict(counters)}
retained=Path(sys.argv[3])
retained_counts=Counter()
for row in map(json.loads,retained.open()):
    native=int(row["native_id"])
    path=urlsplit(row.get("canonical_url") or "").path.rstrip("/").casefold()
    if not path.startswith("/projects/") or native in credited:
        continue
    if path in positioned:
        queue_native.add(native)
        continue
    retained_counts["open_retained_native_key"]+=1
    if any(len(value or "")>=150 for value in (row.get("story"),*(row.get("alternate_topic_texts") or []))):
        long.add(native)
    else:
        remaining[path].add(native)
        retained_counts["open_retained_key_with_no_creator_body"]+=1
with retained.open("rb") as stream:
    input_frames[str(retained)]={"sha256":file_digest(stream,"sha256").hexdigest(),"counts":dict(retained_counts)}

selected={}
rejects=Counter()
archives={}
pattern="CC-MAIN-*-captures.ndjson"
archives_seen=set()
archive_paths=sorted(path for path in workspace.rglob(pattern) if
                     "planeta" not in str(path.parent) and "ulule" not in str(path.parent)
                     and path.stat().st_size>=10000)
for path in archive_paths:
        audit=path.with_name(path.name.replace("-captures.ndjson","-audit.json"))
        if not audit.exists() or path.stat().st_mtime_ns>audit.stat().st_mtime_ns:
            continue
        index=json.loads(audit.read_text())
        collection=index["collection"]
        if not index.get("unique_captures") or not "CC-MAIN-2015"<=collection<="CC-MAIN-2019-47":
            continue
        with path.open("rb") as stream:
            digest=file_digest(stream,"sha256").hexdigest()
        if digest in archives_seen:
            continue
        archives_seen.add(digest)
        counters=Counter()
        for row in map(json.loads,path.open()):
            natives=remaining.get(row["route"])
            if not natives:
                continue
            if len(natives)!=1:
                rejects["ambiguous_prior_native"]+=1
                continue
            native=next(iter(natives))
            capture=(row["filename"],str(row["offset"]),str(row["length"]))
            if native in long or native in queue_native or capture in observed_capture[row["route"]]:
                rejects["prior_full_body_or_identical_capture_or_in_queue"]+=1
                continue
            if row["mime"]=="warc/revisit" or not 25_000<=int(row["length"])<=2_000_000:
                continue
            counters["new_original_for_prior_sparse"]+=1
            def preference(item):
                return item["suffix"]!="rewards",int(item["length"]),item["timestamp"]
            if native not in selected or preference(row)>preference(selected[native]):
                selected[native]={**row,"frame_native_id":native}
        archives[str(path)]={"sha256":digest,"records":index["unique_captures"],"counts":dict(counters)}
assert len({r["route"] for r in selected.values()})==len(selected)
with (local/"stocked-sparse-unused-originals.ndjson").open("w") as stream:
    for row in sorted(selected.values(),key=lambda row:(row["collection"],-int(row["length"]),row["route"])):
        print(json.dumps(row,ensure_ascii=False),file=stream)
audit={"candidate_routes":len(selected),"prior_sparse_distinct_native_ids":len({n for v in remaining.values() for n in v}),
       "exclusions":dict(rejects),"selected_by_collection":dict(Counter(row["collection"] for row in selected.values())),
       "sources":archives,"prior_capture_frames":input_frames}
(local/"stocked-sparse-recovery-audit.json").write_text(json.dumps(audit,indent=2)+"\n")
print({k:v for k,v in audit.items() if k not in {"prior_capture_frames","sources"}},flush=True)
