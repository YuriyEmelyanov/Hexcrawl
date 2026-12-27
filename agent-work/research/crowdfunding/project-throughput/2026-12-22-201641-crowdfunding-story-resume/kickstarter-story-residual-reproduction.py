"""Generate candidate evidence from pinned Kickstarter author stories, without making decisions."""
import argparse
import ast
from collections import Counter, defaultdict
from datetime import datetime, timezone
import csv
import io
import json
from pathlib import Path
import re
import sqlite3
import zipfile
from zoneinfo import ZoneInfo

SOURCE="https://github.com/jtman8/kickstarter-campaign-analysis/blob/4a5b15fe6baad8a697237f11039f95a7eb584a54/kickstarter_updated_with_scraping.csv.zip"
MEMBER="kickstarter_updated_with_scraping.csv"
GUARD=re.compile(r"\b(?:hex(?:es|agons?\w*|[- ]grid|crawl\w*)|role[- ]?playing|game(?:s|play|r)?|RPG|playable|dungeon\w*|dragon[s]?|"
                 r"DMG|mapmaker|overland|world[- ]?building|fantasy maps?|maps? and terrain|miniatures?|dice|card decks?|choose your own adventure|"
                 r"reward has an adventure|rulebooks?|character sheet|regional maps?|venture system|storytelling game|interactive adventure)\b",re.I)
HOLD = re.compile(
    r"\b(?:ttrpg|rpg|rpgs|jdr|d20|5e|d\s*&\s*d|dnd|table[- ]?top|hex(?:crawl\w*|agons?\w*|es|grid)|"
    r"role(?:[ -]?play\w*|[ -]playing)|hexcrawl|sandbox|old school renaissance|osr|shadowdark|m[öo]rk borg|"
    r"pathfinder|fate core|savage worlds|role[- ]playing|rollenspiel|jeux? de r[ôo]le|juegos? de rol|"
    r"campaign setting|adventure module|gamemaster|game master|dungeon master|d[ée]s poly[èe]driques|"
    r"cartograph\w+|hexagonal|map[ -]?making|region(?:al)? maps?|overland|world map|terrain tiles?|"
    r"map generation|build your world|world[ -]?building|dungeon tiles?|settlement generator|monster manual|"
    r"bestiary|pointcrawl|map pack|printable maps?|encounter table|dungeon[s]?|dragon[s]?|"
    r"sourcebook|book of maps|playable\s+(?:characters?|adventure)|bonus\s+(?:adventure|rules)|mobilegame|board[ -]?games?|card[ -]?games?|trading card|playing cards?|tarot|oracle deck|choose your own|"
    r"interactive story|gamebook|interactive fiction|gamif\w+|stretch[ -]goals?|additional rewards?)\b",
    re.I,
)

def reward_text(payload):
    try:
        if len(payload)>90000:return ""
        return " ".join(x[1] for x in ast.literal_eval(payload) if isinstance(x,list) and len(x)>1 and isinstance(x[1],str))
    except (ValueError,SyntaxError,TypeError):
        return ""

CENTRAL = ZoneInfo("America/Chicago")
HEX = re.compile(r"\b(?:hex[- ]?crawls?\w*|hex[- ]grid|regional hex|keyed hex(?:es)?|hex[- ]maps?|wilderness hex|overland hex|hexagonal (?:tiles?|maps?|grid))\b", re.I)


def local_launch(text):
    wall = datetime.fromisoformat(text)
    if wall.tzinfo or wall.replace(tzinfo=CENTRAL, fold=0).utcoffset() != wall.replace(tzinfo=CENTRAL, fold=1).utcoffset():
        return None
    return wall.replace(tzinfo=CENTRAL).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def normalized(text):
    return " ".join(re.sub(r"[^\w]+", " ", text.casefold()).split())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ("archive", "roster", "known_ids", "legacy", "original_pool", "output"):
        parser.add_argument(argument, type=Path)
    parser.add_argument("--archive-cache", type=Path, action="append", required=True)
    args = parser.parse_args()
    known = set(json.loads(args.known_ids.read_text()))
    old_pool = {r["native_id"] for r in json.loads(args.original_pool.read_text())["rows"]}
    manifest = json.loads(args.roster.read_text())
    pending = {nid: year for nid, year, *_ in manifest["rows"] if nid not in known and nid not in old_pool}
    legacy = {(r["year"], normalized(r["title"])) for r in json.loads(args.legacy.read_text()).values() if r.get("title")}
    cached = defaultdict(set)
    for db_file in args.archive_cache:
        with sqlite3.connect(db_file) as db:
            for nid, started, route in db.execute("select k,dt,route from archives"):
                if started:
                    cached[nid].add((started, (route or "").split("?")[0].rstrip("/")))

    counts = Counter()
    proven_time = Counter()
    candidates = {}
    conflicts = set()
    csv.field_size_limit(2 * 1024 * 1024)
    with zipfile.ZipFile(args.archive) as source, source.open(MEMBER) as raw:
        reader = csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))
        for ordinal, archive in enumerate(reader, 1):
            try:
                native_id = int(archive["id"])
                source_launch = local_launch(archive["launched_at"])
            except (ValueError, TypeError):
                continue
            if not source_launch:
                continue
            dates = {date for date, _ in cached.get(native_id, set())}
            if len(dates) == 1:
                key = "exact" if source_launch in dates else "mismatch"
                proven_time[key] += 1
            if native_id not in pending:
                continue
            name, pitch = archive["name"], archive["blurb"]
            body = " ".join((archive.get("story_text") or "").split())
            if len(body) < 100:
                continue
            counts["open_readable"] += 1
            if len(dates)>1 or dates and source_launch not in dates:
                counts["conflicting_native_dates"] += 1
                continue
            year = int(source_launch[:4])
            if year != pending[native_id] or (year, normalized(name)) in legacy or not "2010-01-01" <= source_launch < "2026-12-04":
                counts["potential_alias_or_year_disagreement"] += 1
                continue
            routes = {route for _, route in cached.get(native_id, set()) if route}
            rewards = reward_text(archive.get("rewards") or "")
            combined = " ".join((name,pitch,body,rewards))
            guard = bool(HOLD.search(combined) or GUARD.search(combined))
            hex_match = HEX.search(combined)
            source_kind = "unix_epoch_snapshot_confirmation" if dates else "pinned_author_archive_local_time"
            counts[source_kind] += 1
            if native_id in candidates:
                previous = candidates[native_id]
                if (previous["launch_utc"], normalized(previous["title"])) != (source_launch, normalized(name)):
                    conflicts.add(native_id)
                continue
            row = {
                "platform": "Kickstarter", "native_id": native_id, "launch_utc": source_launch, "launch_year": year,
                "title": name, "canonical_url": next(iter(routes)) if len(routes)==1 else None,
                "source_url": SOURCE,
                "source_locator": {"member": MEMBER, "csv_record_ordinal": ordinal, "physical_last_line": reader.line_num,
                                   "fields": ["id","name","launched_at","blurb","story_text","rewards"]},
                "source_category": archive["category"], "outcome_as_reported": archive["state"], "identity_evidence": source_kind,
                "pitch": pitch, "guard": guard,
                "hex_context": combined[max(0,hex_match.start()-60):hex_match.end()+126] if hex_match else None,
                "public_description": body, "public_rewards": rewards,
            }
            candidates[native_id] = row
    rows = sorted((row for nid, row in candidates.items() if nid not in conflicts),
                  key=lambda r: (r["launch_year"], r["native_id"]))
    counts["hex_evidence_candidate"] = sum(bool(r["hex_context"]) for r in rows)
    counts["without_game_guard"] = sum(not r["guard"] for r in rows)
    counts["duplicate_identity_conflicts"] = len(conflicts)
    args.output.write_text(json.dumps({"counts":counts, "date_parity":proven_time, "rows":rows}, ensure_ascii=False))
    print(counts, proven_time, len(rows))


if __name__ == "__main__":
    main()
