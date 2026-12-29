"""Verify the new native verdicts and protected candidate dispositions."""
import base64
import collections
import gzip
import io
from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).parent

def open_status(path):
    return dict(json.loads(gzip.decompress(base64.b64decode(path.read_bytes()))))

old = open_status(root.parent/"batch122/open-status.json.gz.b64")
new = open_status(root/"open-status.json.gz.b64")
file_map = {}
rows = []
for artifact in sorted(root.glob("decisions-*.ndjson")):
    raw = artifact.read_bytes()
    batch = list(map(json.loads, raw.splitlines()))
    rows.extend(batch)
    file_map[artifact.name] = {"rows":len(batch),"sha256":sha256(raw).hexdigest()}
seen = {r["native_id"] for r in rows}
assert len(rows) == len(seen) == len(old)-len(new)
assert seen == old.keys()-new.keys()
assert all(old[i]=="unresolved_original_creator_scope" for i in seen)
assert all(r["platform"]=="Ulule" and r["verdict"]=="excluded" and
           r["launch_utc"]<"2026-12-04T00:00:00Z" and
           r["author_statement"]!=r["author_corroboration"] and
           len(r["source_sha256"])==64 for r in rows)
assert not ({30718,58597,193750,221143}&seen)
assert not ({90870,8666,61609,198054,191449,104607,113279}&seen)
assert {98361,223206,229541} <= seen
assert all(new[i] != "unresolved_original_creator_scope" for i in (198054,191449,104607,113279))
for path in sorted(root.glob("original-receipts-*.ndjson.gz.b64")):
    with gzip.GzipFile(fileobj=io.BytesIO(base64.b64decode(path.read_bytes()))) as body:
        evidence = [json.loads(line) for line in body]
        assert all(w["native_id"] in old for w in evidence)
audit={"decision_files":file_map,"rows":len(seen),"before_open":len(old),"after_open":len(new),
       "new_known":0,"hold_counts":dict(collections.Counter(
           v if not v.startswith("possible_alias_with_") else "possible_alias" for v in new.values())),
       "tested":["unchanged source universe","exact archived identity and defined cut-off",
                 "disjoint from historical verdicts","two distinct author locators","separate RPG regional holds"]}
(root/"decision-check.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(len(rows),len(new))
