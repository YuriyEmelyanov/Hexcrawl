"""Start from the prior stage's auditable, unresolved CDX source ledger."""
import json
from collections import Counter
import gzip
from pathlib import Path
import sys
from kickstarter_wayback import project_url

previous, folder = map(Path, sys.argv[1:3])
prior_pending = previous/"pending-native-join.ndjson"
candidates = list(map(json.loads, prior_pending.open()))
unattempted = []
attempt = []
seen = set()
previous_selection = {
    project_url(r["original_url"])
    for name in ("archive-queue.ndjson", "next-capture-queue.ndjson")
    for r in map(json.loads, (previous/name).open())
}
for row in candidates:
    route=project_url(row["original_url"])
    assert route and route not in seen and route not in previous_selection
    assert row["frame_native_id"] is None
    seen.add(route)
    if row["capture"][:4] in {"2013","2014"}:
        attempt.append({**row,"native_identity_mode":"first_party_archive_payload_required"})
    else:
        unattempted.append(row)
assert len(attempt)+len(unattempted)==len(candidates)
attempt.sort(key=lambda r:(r["capture"][:4]=="2014",r["capture"],r["original_url"]))
nine = list(map(json.loads,(previous/"next-capture-queue.ndjson").open()))
for file,rows in {
    "archive-queue.ndjson":attempt,
    "unjoined-cdx-index.ndjson":unattempted + [dict(row, frame_native_id=None) for row in nine],
    "pending-native-join.ndjson":unattempted
}.items():
    (folder/file).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
(folder/"route-stock.ndjson").write_text("")
for name in ("next-capture-queue","next-route-stock"):
    (folder/(name+".ndjson")).write_bytes((previous/(name+".ndjson")).read_bytes())
counts=Counter(r["capture"][:4] for r in attempt)
prior_yield=json.loads((previous/"archive-year-yield.json").read_text())
comparable=[row for row in prior_yield if row["year"] in {"2013","2014"}]
yield_evidence={"capture_reads":sum(row["reads"] for row in comparable),
                "embedded_native_record_and_full_creator_story":sum(row["native_and_rich"] for row in comparable),
                "ledger":"archive-year-yield.json"}
audit={"public_locators_before_selection":len(candidates),"ready_new_routes":len(attempt),
       "unmatched_public_capture_addresses":len(unattempted),"captures_by_snapshot_year":dict(sorted(counts.items())),
       "selection_sample":yield_evidence,
       "identity_method":"Only the original archived page's canonical route, project native ID, exact launch date and published project state are accepted.",
       "previous_archive_queue_native_overlap_guard":"No previously attempted route or queued native stock alias is included.",
       "next_with_verified_native_stock":sum(1 for _ in (folder/"next-capture-queue.ndjson").open()),
       "source_selection":"Start with original 2013–2014 public Kickstarter captures previously unmatched in six dated source releases."}
(folder/"archive-queue-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(json.dumps(audit,ensure_ascii=False))
