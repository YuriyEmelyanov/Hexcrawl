"""Reconcile unresolved Kickstarter text archives before offer screening."""
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
import sys
import unicodedata

import reconcile

repo, checkpoint, output, *sources = map(Path, sys.argv[1:])
root = repo / reconcile.CROWDFUNDING
guard_dir = root / "2026-12-23-012114-crowdfunding-author-offers"
_, decided = reconcile.replay(repo, checkpoint)
historical = {int(i) for label,i in decided if label == "Kickstarter" and str(i).isdigit()}
for p in sorted(guard_dir.glob("native-history-guard-*.json")):
    historical.update(int(v) for v in reconcile.read(p).get("Kickstarter",()))
prior_routes = set()
for _, step in reconcile.checkpoint_chain(repo, checkpoint):
    for ref in step.get("decision_refs", []):
        if not ref.endswith((".ndjson", ".ndjson.gz")):
            continue
        for row in reconcile.read(repo/ref):
            key, url = reconcile.record_identity(row,ref)
            if key[0]=="Kickstarter" and (route:=reconcile.route(key,url)[1]):
                prior_routes.add(route)
by_id = {}
all_routes = {}
ambiguous_routes = set()
ambiguous_ids = set()
counts = {}
def clean(s):
    return " ".join(unicodedata.normalize("NFC",s or "").split())
for p in sources:
    stats = counts[p.name] = Counter()
    with p.open(encoding="utf-8") as file:
        for record in map(json.loads, file):
            stats["rows"] += 1
            native = int(record["native_id"])
            url = record.get("canonical_url") or ""
            route = reconcile.route(("Kickstarter",native),url)[1]
            if not route:
                stats["missing_original_route"] += 1
                continue
            if all_routes.setdefault(route,native)!=native:
                ambiguous_routes.add(route)
            if native in historical or route in prior_routes:
                stats["previously_reviewed_or_protected"] += 1
                continue
            title, pitch = (clean(record.get(k)) for k in ("title","pitch"))
            if not title or len(pitch.split())<5 or title.casefold()==pitch.casefold():
                stats["insufficient_pitch"] += 1
                continue
            year=str(record.get("launch_utc") or record.get("launch_year",""))[:4]
            if not year.isdigit() or not 2010<=int(year)<=2026:
                stats["date_unproved"] += 1
                continue
            if native not in by_id:
                by_id[native] = (route,year,[])
            old_route, old_year, offers = by_id[native]
            if old_route!=route or old_year!=year:
                ambiguous_ids.add(native)
                continue
            if any(clean(r["pitch"])==pitch for r in offers):
                stats["duplicate_offer_snapshot"]+=1
                continue
            record.update(original_row_collection=p.name,category=str(record.get("category") or ""),
                          subcategory=str(record.get("subcategory") or ""))
            offers.append(record)
            stats["available_offer_versions"] += 1
cohorts = Counter()
origins = Counter()
with output.open("w",encoding="utf-8") as stream:
    for native,(route,year,offers) in by_id.items():
        if native in ambiguous_ids or route in ambiguous_routes:
            continue
        best=max(offers,key=lambda item:len(item["pitch"]))
        for row in offers:
            if row!=best:
                row.pop("profile_blurb",None)
        best["alternate_offer_texts"]=[r["pitch"] for r in offers if r is not best]
        print(json.dumps(best,ensure_ascii=False),file=stream)
        cohorts[(best["subcategory"] or best["category"] or "unpublished").casefold()]+=1
        origins[best["original_row_collection"]]+=1
print(json.dumps({"input":counts,"unique_text_rows":sum(origins.values()),"cohorts":cohorts,
                  "origins":origins,"ambiguous_routes":len(ambiguous_routes),"ambiguous_ids":len(ambiguous_ids),
                  "protected_native_ids":len(historical)},ensure_ascii=False,indent=2))
