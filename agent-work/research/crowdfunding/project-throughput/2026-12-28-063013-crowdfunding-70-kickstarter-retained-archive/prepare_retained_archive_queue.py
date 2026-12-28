"""Combine independently indexed archive cursors without repeating an archive route."""
from collections import Counter
import json
from pathlib import Path
import sys
from kickstarter_wayback import project_url

older, previous, output = map(Path, sys.argv[1:4])

def read(root, name):
    return [json.loads(line) for line in (root/(name+".ndjson")).open()]

def store(name, rows):
    (output/(name+".ndjson")).write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows))

def route(row):
    return project_url(row["original_url"])

older_untouched=read(older,"untouched-captures")
verified_new=read(previous,"next-capture-queue")
unmatched=read(previous,"pending-native-join")
prior_attempts={route(row) for root in (older, previous) for row in read(root,"source-attempts")}
fixed=[]
held_duplicates=[]
by_native=set()
for row in older_untouched+verified_new:
    if route(row) in prior_attempts or row["frame_native_id"] in by_native:
        held_duplicates.append(row)
        continue
    fixed.append(row)
    by_native.add(row["frame_native_id"])
direct=[]
reserve=[]
for row in unmatched:
    month=row["capture"][:6]
    if "201209"<=month<="201212" or "201501"<=month<="201503":
        assert row["frame_native_id"] is None and route(row) not in prior_attempts
        direct.append({**row,"native_identity_mode":"first_party_archive_payload_required"})
    else:
        reserve.append(row)
queue=sorted(fixed,key=lambda x:(x["capture"][:4],x["capture"]))+sorted(direct,key=lambda x:x["capture"])
assert len({route(row) for row in queue})==len(queue)
assert {route(row) for row in queue}.isdisjoint({route(row) for row in reserve})
scoped_fixed={route(row) for row in fixed}
stock=[row for row in read(older,"route-stock")+read(previous,"next-route-stock") if project_url(row["canonical_url"]) in scoped_fixed]
assert {project_url(row["canonical_url"]):row["native_id"] for row in stock}=={route(row):row["frame_native_id"] for row in fixed}
store("archive-queue",queue)
store("route-stock",stock)
store("unjoined-cdx-index",reserve)
store("pending-native-join",reserve)
store("next-capture-queue",[])
store("next-route-stock",[])
store("retained-native-alternatives",held_duplicates)
audit={
    "ready_new_routes":len(queue),"stock_matched":len(fixed),"direct_original_identity":len(direct),
    "unmatched_public_capture_addresses":len(reserve),
    "captures_by_snapshot_year":dict(sorted(Counter(row["capture"][:4] for row in queue).items())),
    "prior_source_attempt_routes":len(prior_attempts),"alternate_matched_locators_held":len(held_duplicates),
    "stock_source":"2016–2018 remainder from the released archive cursor and nine additional stock-matched locators",
    "direct_source":"Public original snapshots September–December 2012 and January–March 2015 from the released CDX cursor",
    "source_selection":"Start with names already matched to a native ID, then sample the early full-description windows. Embedded native ID, canonical route, exact launch time and public state are required for an unjoined source."
}
(output/"archive-queue-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit)
