"""Verify every compressed source row carries a public, query-free project locator."""
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

root=Path(sys.argv[1])
groups={"archive-queue":set(),"source-attempts":set(),"untouched-captures":set(),"next-capture-queue":set()}
counts=dict.fromkeys(groups,0)
for label,distinct in groups.items():
    for path in sorted(root.glob(label+"-*.ndjson.gz")):
        with gzip.open(path,"rt") as source:
            for row in map(json.loads,source):
                for field in ("original_url","canonical_url","archive_url","final_url"):
                    if field not in row:
                        continue
                    parsed=urlsplit(row[field])
                    assert parsed.scheme in {"http","https"} and not (
                        parsed.query or parsed.fragment or parsed.username or parsed.password
                    ),(path.name,field)
                    assert parsed.hostname in {"www.kickstarter.com","kickstarter.com","web.archive.org"}
                key=(row["original_url"],row["capture"])
                distinct.add(key)
                counts[label]+=1
assert not groups["source-attempts"].intersection(groups["untouched-captures"])
assert groups["archive-queue"] == groups["source-attempts"] | groups["untouched-captures"]
assert len(groups["archive-queue"]) == counts["archive-queue"]
assert counts["untouched-captures"]==len(groups["untouched-captures"])
assert counts["next-capture-queue"]==len(groups["next-capture-queue"])
print(json.dumps({"captured_source_rows":counts,"unique_capture_pairs":{k:len(v) for k,v in groups.items()},
                  "unsafe_locator_fields":0}))
