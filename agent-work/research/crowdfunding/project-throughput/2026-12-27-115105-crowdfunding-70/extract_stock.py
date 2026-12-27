"""Reconcile intact Web Robots snapshots and preserve source text from unreviewed launches."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata

import reconcile

repo = Path(sys.argv[1])
checkpoint = Path(sys.argv[2])
output = Path(sys.argv[3])
audit_path = Path(sys.argv[4])
sources = [Path(p) for p in sys.argv[5:]]
_, reviewed = reconcile.replay(repo, checkpoint)
reviewed_ids = {int(i) for label, i in reviewed if label == "Kickstarter" and str(i).isdigit()}
known_ids = set(reviewed_ids)
prior_routes = set()
for _, report in reconcile.checkpoint_chain(repo, checkpoint):
    for ref in report.get("decision_refs", []):
        if not ref.endswith((".ndjson", ".ndjson.gz")):
            continue
        for row in reconcile.read(repo / ref):
            key, url = reconcile.record_identity(row, ref)
            if key[0] == "Kickstarter" and (route := reconcile.route(key, url)[1]):
                prior_routes.add(route)
root = repo / "agent-work/research/crowdfunding/project-throughput"
for p in root.rglob("ks-*.tsv.gz"):
    with gzip.open(p, "rt") as ledger:
        for line in ledger:
            key = line.split("\t", 1)[0].strip()
            if key.isdigit():
                known_ids.add(int(key))
for p in root.rglob("known-launches-kickstarter*.ndjson"):
    for row in reconcile.read(p):
        key = row.get("native_id") or row.get("id")
        if str(key).isdigit():
            known_ids.add(int(key))

allowed = {"successful", "failed", "canceled", "cancelled", "suspended", "live", "purged"}
cutoff = datetime(2026, 12, 4, tzinfo=timezone.utc)
route_ids = {}
routes_conflict = set()
id_routes = {}
id_conflicts = set()
main = {}
stats = {}
versions = Counter()
for source in sources:
    stat = Counter()
    stats[source.name] = stat
    with gzip.open(source, "rt", encoding="utf-8") as archive:
        for line_no, line in enumerate(archive, 1):
            outer = json.loads(line)
            rec = outer.get("data", outer)
            if not isinstance(rec, dict):
                continue
            for index, row in enumerate(rec.get("projects") or [rec]):
                stat["raw"] += 1
                try:
                    native_id = int(row["id"])
                    date = datetime.fromtimestamp(int(row["launched_at"]), timezone.utc)
                except (KeyError, TypeError, ValueError, OverflowError, OSError):
                    stat["no_origin"] += 1
                    continue
                state = row.get("state")
                if date.year < 2010 or date >= cutoff or state not in allowed:
                    stat["out_of_scope"] += 1
                    continue
                key = "Kickstarter", str(native_id)
                url = ((row.get("urls") or {}).get("web") or {}).get("project") or ""
                route = reconcile.route(key, url)[1]
                if not route:
                    stat["no_original_route"] += 1
                    continue
                if route_ids.setdefault(route, native_id) != native_id:
                    routes_conflict.add(route)
                stamp = date.isoformat()
                if id_routes.setdefault(native_id, (route, stamp)) != (route, stamp):
                    id_conflicts.add(native_id)
                if native_id in reviewed_ids or route in prior_routes:
                    stat["prior_reviewed"] += 1
                    continue
                title = (row.get("name") or "").strip()
                pitch = (row.get("blurb") or "").strip()
                if not title or len(re.findall(r"[^\W\d_]+", pitch)) < 5:
                    stat["insufficient_text"] += 1
                    continue
                if unicodedata.normalize("NFC", pitch.casefold()) == unicodedata.normalize("NFC", title.casefold()):
                    stat["title_only"] += 1
                    continue
                previous = main.get(native_id)
                if previous:
                    stat["repeated_unreviewed_native_id"] += 1
                    if previous["pitch"] != pitch:
                        versions["distinct_archived_offer_versions"] += 1
                    if len(previous["pitch"]) >= len(pitch):
                        continue
                cat = row.get("category") or {}
                cat_slug = cat.get("slug", "") if isinstance(cat, dict) else cat
                sub = cat.get("name") or "" if isinstance(cat, dict) else ""
                main[native_id] = {
                    "platform": "Kickstarter",
                    "native_id": native_id,
                    "canonical_url": url,
                    "launch_utc": stamp,
                    "state": state,
                    "title": title,
                    "pitch": pitch,
                    "category": cat_slug,
                    "subcategory": sub,
                    "profile_blurb": "",
                    "source_capture": source.name,
                    "source_line": line_no,
                    "source_row_in_line": index,
                }
                stat["sufficient_text_observations"] += 1
other = []
held = Counter()
counts = Counter()
offer_counts = Counter()
native_by_year = Counter()
all_by_year = Counter()
with output.open("w", encoding="utf-8") as stream:
    for native, (route, stamp) in id_routes.items():
        if native in id_conflicts or route in routes_conflict:
            held["source_id_route_or_launch_conflict"] += 1
            continue
        all_by_year[stamp[:4]] += 1
        if native not in known_ids:
            native_by_year[stamp[:4]] += 1
        if native not in main:
            continue
        row = main[native]
        counts[stamp[:4]] += 1
        offer_counts[row["category"]] += 1
        print(json.dumps(row, ensure_ascii=False), file=stream)
audit = {
    "sources": stats,
    "known_key_screen": len(known_ids),
    "previous_reviewed_native_id_screen": len(reviewed_ids),
    "previous_reviewed_route_screen": len(prior_routes),
    "archive_offer_versions": versions,
    "archive_valid_original_routes_by_year": all_by_year,
    "archive_native_ids_absent_from_locally_keyed_references_by_year": native_by_year,
    "population_note": "Absence from local keyed references alone does not prove a launch missing from the denominator. The cutoff and previous union must be reconciled before crediting new population.",
    "holds": held,
    "candidate_pool_by_year": counts,
    "candidate_pool_by_category": offer_counts,
    "total_pending_with_text": sum(counts.values()),
}
audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n")
