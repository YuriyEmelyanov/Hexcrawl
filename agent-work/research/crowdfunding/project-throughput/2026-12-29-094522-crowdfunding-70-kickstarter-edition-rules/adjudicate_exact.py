"""Record campaign-level verdicts after archive, later-credit, and cross-ID guards."""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import urlsplit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("out",type=Path)
parser.add_argument("cursor",type=Path)
parser.add_argument("source_db",type=Path)
args = parser.parse_args()
root = args.out
queue = [json.loads(l) for l in (root/"queue.ndjson").read_text().splitlines()]
cursor = json.loads(args.cursor.read_text())
assert len(cursor)==len(queue)==len({r["native_id"] for r in queue})==304
assert {r[0] for r in cursor}=={r["native_id"] for r in queue}
additional_block = set(json.loads((root/"supplemental-exclusion-ids.json").read_text()))
checked_scope = {}
for line in (root/"verified-scope.tsv").read_text().splitlines():
    native, kind, evidence = line.split("\t")
    assert int(native) not in checked_scope and evidence.strip()
    checked_scope[int(native)]=(kind,evidence)
primary = json.loads((root/"primary-sources.json").read_text())
proofs = json.loads((root/"scope-proofs.json").read_text())
attempted = {json.loads(l)["native_id"] for name in ("receipt-campaign-rewards.ndjson","receipt-publisher-originals.ndjson")
             for l in (root/name).read_text().splitlines()}
def route(url):
    return urlsplit(url).path.lower().rstrip("/").partition("/projects/")[2]
def text(value):
    return " ".join(re.findall(r"\w+",re.sub(r"\b(?:relaunch\w*|cancelled|canceled|suspended)\b","",value.casefold())))
route_ids=defaultdict(set)
title_ids=defaultdict(set)
named = {text(r["title"]) for r in queue}
with sqlite3.connect(args.source_db) as db:
    for native, path, title in db.execute("select distinct native_id, route, title from listing"):
        route_ids[path.casefold()].add(native)
        key=text(title)
        if key in named:
            title_ids[key].add(native)
rows, deferred = [], []
for row in queue:
    native = row["native_id"]
    kind, evidence = checked_scope.get(native,("hold","Requires exact original offer, rules or reward scope"))
    canonical = route(row["canonical_url"])
    if native in additional_block:
        hold = "historical_credit_found"
    elif row["hold_reason"]:
        hold = row["hold_reason"]
    elif len(route_ids[canonical] | {native})>1 or len(title_ids[text(row["title"])] | {native})>1:
        hold = "potential_cross_id_title_or_route_alias"
    elif kind=="hold":
        hold = "insufficient_scope_evidence"
    else:
        hold = None
    if hold:
        deferred.append({"native_id":native,"reason":hold,"detail":evidence})
        continue
    rec = dict(platform="Kickstarter",native_id=native,canonical_url=row["canonical_url"],title=row["title"],
          launch_utc=row["launch_utc"],verdict="included" if kind=="ready_regional_hexcrawl" else "excluded",
          scope_rule=kind,scope_evidence=evidence,
          archived_creator_summary=row["pitch"],archive_ref=row["archive_ref"],
          original_locator={k:row[k] for k in ("archive_url","source_sha256","source_capture","source_url","source_line","source_row_in_line","state") if k in row})
    if str(native) in primary:
        rec["first_party_sources"]=primary[str(native)]
    if str(native) in proofs:
        rec["scope_proof"]=proofs[str(native)]
    assert rec.get("scope_proof")
    if rec["verdict"]=="included":
        assert rec.get("first_party_sources")
    rows.append(rec)
accepted={r["native_id"] for r in rows}
assert len(rows)==len(accepted)==len(queue)-len(deferred)
assert not accepted & additional_block
def write(name,obj):
    (root/name).write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n")
write("next-native-ids.json",[r for r in cursor if r[0] not in accepted])
write("open-status.json",deferred)
write("credited-ids.json",sorted(accepted))
for path in root.glob("decisions-*.ndjson"):
    path.unlink()
for i in range(0,len(rows),45):
    (root/f"decisions-{i:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows[i:i+45]))
summary={"eligible_frontier":len(queue),"reviewed":len(rows),"unresolved":len(deferred),
         "originals_attempted":len(attempted),"originals_unattempted_and_unresolved":sum(r["native_id"] not in attempted for r in deferred),
         "attempted_and_retained":sum(r["native_id"] in attempted for r in deferred),"identity_or_date_resolved":sum(not r["hold_reason"] for r in queue),
         "explicit_scope_attempts":len(checked_scope),"overlap_with_additional_guard":len(accepted&additional_block),
         "by_rule":dict(Counter(r["scope_rule"] for r in rows)),
         "remaining_reasons":dict(Counter(r["reason"] for r in deferred)),
         "source_cursor_sha256":sha256(args.cursor.read_bytes()).hexdigest()}
write("merge-audit.json",summary)
print(summary)
