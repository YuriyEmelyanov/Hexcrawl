"""Join Kickstarter author-pitch and native catalogs without using the competition's surrogate ID."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import unicodedata
from zoneinfo import ZoneInfo

from review_csv import exclusion, read_json


def normalize(text):
    s = unicodedata.normalize("NFKC", text or "").lower().replace("(canceled)", "")
    return " ".join(re.findall(r"[^\W_]+", s))


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        csv.field_size_limit(2 * 1024 * 1024)
        reader = csv.DictReader(stream)
        assert reader.fieldnames
        while True:
            physical_line = reader.line_num + 1
            row = next(reader, None)
            if row is None:
                break
            yield physical_line, row


def join_csv(pitches, archive, first_year, last_year):
    index = defaultdict(dict)
    paris = ZoneInfo("Europe/Paris")
    for line, row in csv_rows(pitches):
        if not re.fullmatch(r"kkst\d+", row.get("project_id") or ""):
            continue
        try:
            epoch = int(row["launched_at"])
            timestamp = datetime.fromtimestamp(epoch, timezone.utc)
        except (ValueError, KeyError, TypeError, OSError):
            continue
        if first_year <= timestamp.year <= last_year:
            local = timestamp.astimezone(paris).strftime("%Y-%m-%d %H:%M:%S")
            index[local, normalize(row["name"])][row["project_id"]] = (line, row, epoch)
    for line, row in csv_rows(archive):
        launch = row.get("launched") or ""
        if not (row.get("ID") or "").isdigit() or not re.match(r"^20\d\d-", launch):
            continue
        if not first_year <= int(launch[:4]) <= last_year:
            continue
        candidates = index.get((row["launched"], normalize(row["name"])), {})
        if len(candidates) != 1:
            continue
        pitch_line, pitch, epoch = next(iter(candidates.values()))
        yield [int(row["ID"]), row["name"], epoch, pitch["desc"],
               row["main_category"].lower() + "/" + row["category"].lower(), pitch["keywords"],
               row["state"], pitch_line, line, int(pitch["project_id"][4:]),
               row["currency"], row["goal"]]


def review_joined(rows, known_ids, known_routes, pitch_url, archive_url):
    legacy_slugs = {p.rstrip("/").rsplit("/", 1)[-1] for p in known_routes}
    legacy_titles = {(data.get("year"), normalize(data.get("title"))) for data in known_routes.values()}
    by_pitch = defaultdict(set)
    by_native = defaultdict(dict)
    counts = Counter()
    for row in rows:
        native_id, title, epoch, _, _, _, _, _, _, surrogate, _, _ = row
        by_pitch[surrogate].add(native_id)
        by_native[native_id][epoch, normalize(title)] = row
    reviewed, pending = [], []
    for native_id, matches in by_native.items():
        if native_id in known_ids:
            counts["already_reviewed_native_id"] += 1
            continue
        if len(matches) != 1:
            counts["native_id_with_conflicting_launches"] += 1
            continue
        native_id, title, epoch, pitch, category, slug, outcome, pitch_line, archive_line, surrogate, _, _ = next(iter(matches.values()))
        dt = datetime.fromtimestamp(epoch, timezone.utc)
        if (dt.year, normalize(title)) in legacy_titles or slug in legacy_slugs:
            counts["legacy_possible_alias"] += 1
            continue
        if len(by_pitch[surrogate]) != 1:
            counts["surrogate_row_matches_multiple_native_launches"] += 1
            continue
        original = dict(platform="Kickstarter", native_id=native_id, launch_year=dt.year,
                        launch_utc=dt.isoformat().replace("+00:00", "Z"), title=title,
                        source_url=f"{pitch_url}#L{pitch_line}",
                        source_locator="Archived creator pitch; exact normalized title and original launch second join.",
                        native_evidence_url=f"{archive_url}#L{archive_line}", archived_category=category,
                        outcome_as_reported=outcome, pitch_surrogate=f"kkst{surrogate}")
        status, evidence = exclusion(title, pitch or "", category)
        if status:
            reviewed.append({**original, "status": status,
                             "basis": f"Creator pitch explicitly names the funded format ({evidence})."})
        else:
            pending.append({**original, "status": "U:campaign_type_open", "reason": evidence})
    return reviewed, pending, counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project-ids", required=True, action="append", type=Path)
    parser.add_argument("--legacy-routes", required=True, type=Path)
    parser.add_argument("--pitch-url", required=True)
    parser.add_argument("--archive-url", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--pitches", type=Path)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--first-year", type=int, default=2010)
    parser.add_argument("--last-year", type=int, default=2015)
    parser.add_argument("joined_fragments", nargs="*", type=Path)
    args = parser.parse_args()
    if args.pitches and args.archive:
        rows = list(join_csv(args.pitches, args.archive, args.first_year, args.last_year))
    elif args.joined_fragments:
        rows = [r for f in args.joined_fragments for r in read_json(f)]
    else:
        parser.error("supply either both source CSVs or prejoined fragments")
    native_ids = {i for p in args.project_ids for i in read_json(p)}
    reviewed, pending, omitted = review_joined(rows, native_ids, read_json(args.legacy_routes),
                                              args.pitch_url, args.archive_url)
    result = dict(reviewed=reviewed, pending=pending, omitted=omitted, joined_rows=len(rows))
    args.output.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({**result, "reviewed": len(reviewed), "pending": len(pending)}, ensure_ascii=False))


if __name__ == "__main__":
    main()