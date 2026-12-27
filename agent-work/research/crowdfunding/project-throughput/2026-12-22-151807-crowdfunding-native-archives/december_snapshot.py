"""Screen the publisher-linked December Kickstarter snapshot from verified ZIP members."""
import csv
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
import zipfile

root = Path(__file__).parent
work = root.parent
sys.path.insert(0, str(work / "0819-planeta"))
import review_feb2026_native_snapshot as snapshot
from review_creator_offer_v2 import rule as v2
from review_creator_offer_v3 import rule as v3
from review_creator_offer_v4 import rule as v4
from review_creator_offer_v5 import rule as v5
from review_feb2026_corroborated_pending import rule as corroborated
from review_join import normalize
from review_new_native_snapshots import load_registry


SOURCE = "https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_2026-12-14T09_30_40_630Z.zip"
CATALOG = "https://webrobots.io/kickstarter-datasets/"
MEMBER = re.compile(r"Kickstarter(?:\d{3})?\.csv")
PROTECT = re.compile(
    r"\b(?:hex(?:es|crawl\w*|agonal)|hexcrawl\w*|"
    r"settings? supplements?|rpg adventures?|5e adventures?|5e-compatible PDF|stats? blocks?|"
    r"PDF(?:-files?)? (?:and|for) (?:cards and rules|adventure|game systems?)|"
    r"(?:playable|solo|co-op) .{0,32} (?:STLs?|figures|miniatures)|"
    r"STLs? .*?(?:and a zine|and adventure|campaign book)|alternate rules?|"
    r"adventures? for .{0,20}level|game systems?|"
    r"explor(?:ing|ation) (?:with|using|by) (?:a |an )?hex)\b", re.I
)
DIRECT = re.compile(
    r"\b(?:hexcrawl\w*|hex[- ]crawls?|hex[- ]maps?|keyed hex(?:es)?|"
    r"hexes to explore|hexagonal (?:wilderness|overland)|wilderness hexes|"
    r"west[ -]marches|overland (?:exploration|map)|regional hexcrawl)\b", re.I
)


def original_members(archive, target):
    results = {}
    with zipfile.ZipFile(archive) as source:
        for info in source.infolist():
            filename = info.filename
            if not MEMBER.fullmatch(filename) or filename in results:
                raise ValueError(f"Unexpected or duplicate archive member {filename!r}")
            with source.open(info) as inp, (target / filename).open("wb") as out:
                shutil.copyfileobj(inp, out)
            results[filename] = {"size": info.file_size, "crc32": f"{info.CRC:08x}"}
    return results


def decision(title, pitch, category):
    if PROTECT.search(title + " " + pitch):
        return None, None, "tabletop_or_regional_protection"
    status, basis, reason = snapshot.rule(title, pitch, category)
    if status:
        return status, basis, None
    if reason == "independent_funded_product_unresolved":
        for classifier in (corroborated, v2, v3, v4, v5):
            status, basis = classifier(title, pitch, category)
            if status:
                return status, basis, None
    return None, None, reason


def main(archive, existing_decisions, outdir):
    overlay = json.loads(existing_decisions.read_text())
    prior, known_routes = load_registry([
        root / "verified-1323-baseline-ids.json",
        work / "1123/final-run-ids-2847.json",
        work / "1123/new-ks-known.json",
        work / "0819-planeta/0924-csv-exclude-ids.json",
        work / "0924-bulk/active-run-closed.json",
    ])
    prior.update(row["native_id"] for row in overlay if row["platform"] == "Kickstarter")
    legacy = json.loads((work / "dedup-source/x4.json").read_text())
    legacy_names = {normalize(row.get("title", "")) for row in legacy.values()}
    legacy_slugs = {url.rsplit("/", 1)[-1].lower() for url in known_routes}
    cut = "2026-02-13"
    outdir.mkdir(parents=True, exist_ok=True)
    with archive.open("rb") as stream:
        sha = hashlib.file_digest(stream, "sha256").hexdigest()
    members = original_members(archive, outdir)
    counts = Counter()
    route_ids = defaultdict(set)
    record_by_id = defaultdict(list)
    for r in snapshot.original_rows({}, [outdir / x for x in members], counts):
        route_ids[r[5]].add(r[0])
        record_by_id[r[0]].append(r)

    for batch in ("after_february_snapshot", "historical_overlap"):
        manifest = {"counts": Counter(), "by_year": defaultdict(Counter), "rows":[], "pending":[], "audit":[], "regional_candidates":[]}
        for native_id, records in record_by_id.items():
            k, title, stamp, category, outcome, url, pitch, src, line = records[0]
            year = stamp.year
            date = stamp.date().isoformat()
            if (date >= cut) != (batch == "after_february_snapshot"):
                continue
            source = src.rsplit("/", 1)[-1]
            details = manifest["by_year"][year]
            details["unique_archived_in_agreed_period"] += 1
            if native_id in prior:
                details["previously_reviewed_native_id"] += 1
                continue
            all_evidence = {(normalize(x[1]), x[2], x[5]) for x in records}
            why = None
            verdict = basis = None
            if len(all_evidence) != 1 or len(route_ids[url]) != 1:
                why = "unresolved_identity_or_original_launch_conflict"
            elif normalize(title) in legacy_names or url.rsplit("/", 1)[-1].lower() in legacy_slugs:
                why = "unresolved_possible_legacy_alias"
            else:
                outcomes = {decision(x[1], x[6], x[3]) for x in records}
                if len(outcomes) == 1:
                    verdict, basis, why = outcomes.pop()
                else:
                    why = "unresolved_conflicting_creator_offers"
            row = dict(platform="Kickstarter", native_id=k, title=title, launch_year=year,
                       launch_utc=stamp.isoformat().replace("+00:00", "Z"), canonical_url=url,
                       source_url=SOURCE,
                       source_locator={"archive_member":source,"physical_csv_line":line},
                       archived_category=category, outcome_as_reported=outcome)
            if verdict:
                manifest["rows"].append(dict(row, status=verdict,
                                              basis=f"Archived original creator pitch identifies the funded offer ({basis})."))
                manifest["audit"].append([k,pitch])
                details["proposed_verdict"] += 1
            else:
                manifest["pending"].append([native_id,source,line,why])
                details["pending"] += 1
                manifest["counts"][why] += 1
            if why and DIRECT.search(title+" "+pitch):
                manifest["regional_candidates"].append(dict(row,reason=why))
        (outdir / (batch + ".json")).write_text(json.dumps(manifest,ensure_ascii=False))

    stats = {"catalog":CATALOG, "source":SOURCE, "archive_sha256":sha, "archive_bytes":archive.stat().st_size,
             "source_members": members, "observed_records":counts, "unique_archived_native_ids":len(record_by_id),
             "new_launch_period_start":cut+"T00:00:00Z", "period_end_exclusive":"2026-12-04T00:00:00Z"}
    (outdir / "summary.json").write_text(json.dumps(stats,ensure_ascii=False))
    print(stats["archive_bytes"], sha, len(members), counts, len(record_by_id))


if __name__ == "__main__":
    csv.field_size_limit(3 * 1024 * 1024)
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))