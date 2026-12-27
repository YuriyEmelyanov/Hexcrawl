"""Reopen source-exact pitches with an independently archived Kickstarter identity."""
from collections import Counter
import csv
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import sys
import zipfile

import reconcile

repo, work, checkpoint, april = map(Path, sys.argv[1:5])
root = repo / "agent-work/research/crowdfunding/project-throughput"
source_dir = root / "2026-12-22-081952-crowdfunding-independent-sources"
sys.path.insert(0, str(source_dir / "mid-csv-rules"))
from review_join import join_csv

_, reviewed = reconcile.replay(repo, checkpoint)
historical = root / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
history = set()
for part in reconcile.read(historical)["parts"]:
    data = reconcile.read(repo / part["ref"])
    history.update(int(x) for x in data.get("Kickstarter", []))
history.update(int(i) for label,i in reviewed if label == "Kickstarter" and str(i).isdigit())
sources = {}
unique = {}
unresolved = set()
counts = Counter()
for cohort, first, last in [("early", 2010, 2015), ("mid",2015,2017)]:
    stem = f"kickstarter-{cohort}-competition-native-joined"
    manifest = next(source_dir.glob(stem+"-*-manifest.json"))
    scope = reconcile.read(manifest)
    input_pitch = work / (cohort + ".csv")
    sources[cohort] = {"url": scope["source_pitch_url"],"source_csv":input_pitch.name}
    with gzip.open(source_dir / (stem + "-pending.json.gz"), "rt", encoding="utf-8") as file:
        pending = json.load(file)
    allowed = {(i,pitch,anchor) for i,_,pitch,anchor,_ in pending["rows"]}
    for native, title, epoch, pitch, cat, slug, outcome, line, native_line, surrogate, _, _ in join_csv(input_pitch, work / "native.csv", first,last):
        if (native,line,native_line) not in allowed or native in history:
            continue
        if outcome not in {"successful", "failed", "canceled", "cancelled", "suspended", "live"}:
            counts["ineligible_launch_state"] += 1
            continue
        if not title or not pitch or title.strip().casefold() == pitch.strip().casefold() or len(pitch.split()) < 6:
            counts["insufficient_pitch"] += 1
            continue
        candidate = {
            "platform":"Kickstarter", "native_id":native,
            "launch_utc":datetime.fromtimestamp(epoch,timezone.utc).isoformat(),
            "title":title, "pitch":pitch, "category":cat,
            "state":outcome,"subcategory":"","profile_blurb":"",
            "source_url":f"{scope['source_pitch_url']}#L{line}",
            "native_evidence_url":f"{scope['native_archive_url']}#L{native_line}",
            "source_match":"Prior retained exact pitch, original campaign title and launch-second join.",
        }
        if native in unique:
            if unique[native]["launch_utc"] != candidate["launch_utc"]:
                unresolved.add(native)
                continue
            if len(unique[native]["pitch"]) >= len(candidate["pitch"]):
                continue
        unique[native] = candidate
    counts[f"{cohort}_previously_pending"] = len(allowed)
sources["native"] = {"url":scope["native_archive_url"],"source_csv":"native.csv"}

# Use the original campaign route when the pinned April archive can attest it.
with zipfile.ZipFile(april) as archive, archive.open(archive.namelist()[0]) as raw:
    for row in csv.DictReader(io.TextIOWrapper(raw,encoding="utf-8-sig"),strict=True):
        if not row.get("id","").isdigit() or int(row["id"]) not in unique:
            continue
        native = int(row["id"])
        candidate = unique[native]
        url = row.get("project_url")
        if not url:
            continue
        existing = candidate.get("canonical_url")
        if existing and reconcile.route(("Kickstarter",native),existing) != reconcile.route(("Kickstarter",native),url):
            unresolved.add(native)
            continue
        if reconcile.route(("Kickstarter",native),url)[1]:
            candidate["canonical_url"] = url

dest = work / "joined-residual.ndjson"
with dest.open("w",encoding="utf-8") as file:
    for native, candidate in unique.items():
        if native in unresolved or not candidate.get("canonical_url"):
            counts["held_original_route_or_date"] += 1
            continue
        print(json.dumps(candidate,ensure_ascii=False),file=file)
        counts["with_independent_native_id_and_route"] += 1

for source in sources.values():
    path = work / source["source_csv"]
    payload = path.read_bytes()
    source.update(bytes=len(payload),sha256=sha256(payload).hexdigest())
(work / "joined-source-manifest.json").write_text(json.dumps({
    "counts":counts,"sources":sources,
    "historical_guard_ref":historical.relative_to(repo).as_posix(),
    "reconciliation_note":"Both joined cohorts have exact native IDs and launch-second identity from the pinned CSVs. The same saved known-year cohort and publication boundary apply. The inputs revive pitch evidence for open identities; they do not increase the population floor by themselves.",
},ensure_ascii=False,indent=2)+"\n")
