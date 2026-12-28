"""Verify every compressed source row carries a public, query-free project locator."""
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit
from kickstarter_wayback import project_url

root=Path(sys.argv[1])
groups={"archive-queue":set(),"source-attempts":set(),"untouched-captures":set(),"next-capture-queue":set(),
        "unjoined-cdx-index":set(),"pending-native-join":set()}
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
                if label in {"archive-queue","unjoined-cdx-index"}:
                    assert project_url(row["original_url"]), (path.name, key)
                    if label=="unjoined-cdx-index":
                        assert row["frame_native_id"] is None, (path.name,key)
                    else:
                        assert isinstance(row["frame_native_id"],int), (path.name,key)
                distinct.add(key)
                counts[label]+=1
assert not groups["source-attempts"].intersection(groups["untouched-captures"])
assert groups["archive-queue"] == groups["source-attempts"] | groups["untouched-captures"]
assert len(groups["archive-queue"]) == counts["archive-queue"]
assert counts["untouched-captures"]==len(groups["untouched-captures"])
assert counts["next-capture-queue"]==len(groups["next-capture-queue"])
matched={project_url(url) for url,_ in groups["archive-queue"]}
unjoined={project_url(url) for url,_ in groups["unjoined-cdx-index"]}
assert len(matched)==counts["archive-queue"]
assert len(unjoined)==counts["unjoined-cdx-index"]
assert matched.isdisjoint(unjoined)
assert groups["next-capture-queue"] <= groups["unjoined-cdx-index"]
assert groups["pending-native-join"] <= groups["unjoined-cdx-index"]
assert groups["next-capture-queue"].isdisjoint(groups["pending-native-join"])
assert counts["pending-native-join"]==len(groups["pending-native-join"])
next_frame={}
for path in root.glob("next-route-stock-*.ndjson.gz"):
    with gzip.open(path,"rt") as source:
        for row in map(json.loads,source):
            route=project_url(row["canonical_url"])
            assert route and route not in next_frame and row["inventory_witnesses"]
            next_frame[route]=row["native_id"]
assert set(next_frame)=={project_url(url) for url,_ in groups["next-capture-queue"]}
print(json.dumps({"captured_source_rows":counts,"unique_capture_pairs":{k:len(v) for k,v in groups.items()},
                  "unsafe_locator_fields":0}))
