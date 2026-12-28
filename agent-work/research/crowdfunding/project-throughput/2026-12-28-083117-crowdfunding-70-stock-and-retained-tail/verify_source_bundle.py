"""Verify every compressed source row carries a public, query-free project locator."""
import gzip
from hashlib import sha256
import json
import re
from pathlib import Path
import sys
from urllib.parse import urlsplit
from kickstarter_wayback import archive_url, project_url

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
                if label == "source-attempts" and row.get("expected_capture_sha256") and not row.get("error"):
                    assert row["source_sha256"] == row["expected_capture_sha256"]
                if label == "source-attempts" and row.get("frame_native_id") is None and not row.get("error"):
                    assert row["native_identity_mode"] == "first_party_archive_payload_required"
                    assert row["native_id_and_date_witness"] == "original_current_project"
                    assert isinstance(row["native_id"],int) and row["native_id"] > 0
                    assert project_url(row["original_url"]) == project_url(row["canonical_url"])
                    assert re.sub(r"\D","",row["launch_utc"]) <= archive_url(row["final_url"])[1]
                key=(row["original_url"],row["capture"])
                if label in {"archive-queue","unjoined-cdx-index"}:
                    assert project_url(row["original_url"]), (path.name, key)
                    if label=="unjoined-cdx-index":
                        assert row["frame_native_id"] is None, (path.name,key)
                    else:
                        if row.get("native_identity_mode") == "first_party_archive_payload_required":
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
originals={(row["native_id"],row["archive_url"],row["source_sha256"])
           for path in root.glob("source-attempts-*.ndjson.gz")
           for row in map(json.loads,gzip.open(path,"rt")) if row.get("native_id")}
recovery_rows=[row for path in root.glob("parser-recovery-attempts-*.ndjson.gz")
               for row in map(json.loads,gzip.open(path,"rt"))]
assert all((row["native_id"],row["archive_url"],row["source_sha256"]) in originals for row in recovery_rows)
assert len({row["native_id"] for row in recovery_rows}) == len(recovery_rows)
legacy_backlog=[row for path in sorted(root.glob("legacy-description-backlog-*.ndjson.gz"))
                for row in map(json.loads,gzip.open(path,"rt"))]
if legacy_backlog:
    source_digest=sha256((root/"legacy-description-backlog.ndjson").read_bytes()).hexdigest()
    legacy_meta=json.loads((root/"legacy-description-backlog.json").read_text())
    assert source_digest==legacy_meta["candidate_ledger_sha256"]
    assert len({row["native_id"] for row in legacy_backlog})==legacy_meta["ready_previously_blank_uncredited_native"]==len(legacy_backlog)
    assert {project_url(row["original_url"]) for row in legacy_backlog}.isdisjoint(matched)
    for row in legacy_backlog:
        assert not urlsplit(row["archive_url"]).query and urlsplit(row["archive_url"]).hostname=="web.archive.org"
prequeue_expected=json.loads((root/"archive-queue-audit.json").read_text())
prequeue_paths=root.glob("prequeue-held-*.ndjson.gz")
prequeue_rows=[row for path in sorted(prequeue_paths) for row in map(json.loads,gzip.open(path,"rt"))]
prequeue_routes={project_url(row["original_url"]) for row in prequeue_rows}
assert len(prequeue_routes)==len(prequeue_rows)==sum(prequeue_expected["held_before_retrieval"].values())
assert None not in prequeue_routes and prequeue_routes.isdisjoint(matched)
assert len(prequeue_rows)+len(matched)==prequeue_expected["prejoin_indexed_routes"]
print(json.dumps({"captured_source_rows":counts,"unique_capture_pairs":{k:len(v) for k,v in groups.items()},
                  "recovery_attempts_joined_to_original_source":len(recovery_rows),
                  "prepared_legacy_recovery_backlog":len(legacy_backlog),"prequeue_replay_exclusions":len(prequeue_rows),"unsafe_locator_fields":0}))
