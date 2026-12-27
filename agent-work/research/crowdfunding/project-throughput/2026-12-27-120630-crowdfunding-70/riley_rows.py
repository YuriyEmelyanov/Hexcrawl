"""Reopen the original archived Riley creator blurbs by their saved native IDs and rows."""
from collections import Counter
import csv
from datetime import datetime
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

import reconcile

repo, work, checkpoint = map(Path, sys.argv[1:4])
root = repo / "agent-work/research/crowdfunding/project-throughput"
base = root / "2026-12-22-081952-crowdfunding-independent-sources"
manifest = reconcile.read(base / "kickstarter-riley-csv-manifest.json")
pending = reconcile.read(base / "kickstarter-riley-pending.json.gz")["rows"]
_, reviewed = reconcile.replay(repo, checkpoint)
historical = root / "2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
guard = {int(i) for label,i in reviewed if label == "Kickstarter" and str(i).isdigit()}
for part in reconcile.read(historical)["parts"]:
    data = reconcile.read(repo / part["ref"])
    guard.update(int(i) for i in data.get("Kickstarter", []))
allow = {int(row[0]): row for row in pending if int(row[0]) not in guard}
years = {}
for path in root.glob("*/ks-*.tsv.gz"):
    year = int(path.name.removesuffix(".tsv.gz").split("-")[-1])
    with gzip.open(path,"rt",encoding="utf-8") as file:
        for line in file:
            i = int(line.split("\t", 1)[0])
            if i in allow and years.setdefault(i,year) != year:
                years[i] = None
stats = Counter()
seen = set()
with (work / "riley.csv").open(newline="", encoding="utf-8-sig") as file, (work/"riley-residual.ndjson").open("w",encoding="utf-8") as out:
    csv.field_size_limit(2*1024*1024)
    reader = csv.DictReader(file)
    while True:
        line = reader.line_num + 1
        raw = next(reader,None)
        if raw is None:
            break
        if not (raw.get("id") or "").isdigit():
            continue
        i = int(raw["id"])
        prev = allow.get(i)
        if not prev or i in seen:
            continue
        try:
            date = datetime.fromisoformat(raw["launched_at"])
            link = ((json.loads(raw["urls"]).get("web") or {}).get("project") or "")
        except (ValueError,TypeError):
            stats["invalid_campaign_identity"] += 1
            continue
        if urlsplit(link).netloc.casefold() not in ("www.kickstarter.com","kickstarter.com") or reconcile.route(("Kickstarter",i),link) != reconcile.route(("Kickstarter",i),prev[2]):
            stats["route_conflict"] += 1
            continue
        if raw.get("slug","").casefold() != urlsplit(link).path.rstrip("/").rsplit("/",1)[-1].casefold():
            stats["slug_conflict"] += 1
            continue
        if not 2010 <= date.year <= 2018 or (date.month,date.day) in {(12,31),(1,1)} or years.get(i)!=date.year or prev[1]!=date.year:
            stats["date_or_year_unverified"] += 1
            continue
        if raw["state"] not in {"successful","failed","canceled","cancelled","suspended","live"}:
            stats["ineligible_launch_state"] += 1
            continue
        pitch = (raw["blurb"] or "").strip()
        title = (raw["name"] or "").strip()
        if len(pitch.split())<6 or pitch.casefold()==title.casefold() or not title:
            stats["insufficient_pitch"] += 1
            continue
        seen.add(i)
        stats["candidate_rows"] += 1
        citation = f"{manifest['source']}#L{line}"
        print(json.dumps({"platform":"Kickstarter","native_id":i,"title":title,"pitch":pitch,
                          "launch_year":date.year,"launch_date_as_archived":date.date().isoformat(),
                          "canonical_url":link,"category":"","subcategory":raw.get("category") or "",
                          "state":raw["state"],"source_url":citation,"prior_locator":prev[3],
                          "source_match":"Native project ID, exact creator/project route, archive launch year and source row."},
                         ensure_ascii=False), file=out)
p=work/"riley.csv"
digest=sha256(p.read_bytes()).hexdigest()
(work/"riley-source-manifest.json").write_text(json.dumps({
    "counts":stats,"bytes":p.stat().st_size,"sha256":digest,"source":manifest["source"],
    "saved_pending_ref":manifest["pending_ref"],
    "population_note":"Source reopens existing known launch rows. No denominator change.",
},ensure_ascii=False,indent=2)+"\n")
