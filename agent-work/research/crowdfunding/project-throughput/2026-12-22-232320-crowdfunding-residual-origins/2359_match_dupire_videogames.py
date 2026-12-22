"""Join Dupire's video-game sample to native dates and creators' original Kickstarter pitches."""
from collections import defaultdict, Counter
import csv
from datetime import datetime, timezone
import hashlib
from importlib import import_module
from io import StringIO
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit

here=Path(__file__).parent
base=import_module("2257_kickstarter_specific_pitch")
sheet="https://docs.google.com/spreadsheets/d/1s8Be0Py5gN9thqPjKdu7WBM3Anlf8Tg-5SjzbebZ5tk/edit#gid=0"
def normalize(route):
    u=urlsplit(route or "")
    pieces=u.path.strip("/").split("/")
    if u.hostname not in ("www.kickstarter.com","kickstarter.com") or len(pieces)<3 or pieces[0]!="projects":
        return None
    return "/"+"/".join(pieces[:3]).casefold()

def fold(t):
    return " ".join(unicodedata.normalize("NFKC",t).casefold().split())

source_by_route=defaultdict(list)
for line in (here/"2357-julien-dupire-kickstarter.jsonl").open():
    row=json.loads(line)
    if len(row)<7 or not row[6] or not isinstance(row[6],str):
        continue
    route=normalize(row[6])
    if route and row[1]:
        source_by_route[route].append(row[:7])

all_slugs={x.rsplit("/",1)[1] for x in source_by_route}
csv.field_size_limit(3<<20)
outcomes={"successful","failed","canceled","cancelled","suspended","live"}
platform_guard=re.compile(r"\b(?:PC|Mac|Linux|Xbox|PlayStation|PS[2345V]|Wii(?: U)?|Switch|"
                          r"iOS|Android|Steam|Dreamcast|Oculus|Sega|DS|GBA|browser|retro|3DS)\b",re.I)
rpg_guard=re.compile(r"\b(?:table[ -]top|D&D|Dungeons & Dragons|roleplaying [gs]ystem|"
                     r"règles|TTRPG|miniatures?|printable maps?|physical board game|"
                     r"board game|gamebook|hex[- ]?crawls?|hex[- ]grid|encounter builder|"
                     r"map[- ]?maker|cartograph\w*|play[ -]by[ -]post|physical app companion)\b",re.I)
video_guard=re.compile(r"\b(?:PC|Mac|Linux|Xbox|PlayStation|PS[2345V]|Nintendo|Steam|Android|iOS|"
                       r"shooter|platformer|video[ -]game|metroidvania|roguelike|"
                       r"computer game|mobile game|mmorpg|sprites?|pixel art|"
                       r"app store|download(?:able)? game|point.and.click|"
                       r"digital (?:game|version|download)|game engine|"
                       r"video game development|"
                       r"real.time strategy|first.person|single.player|graphics|"
                       r"2D|3D|pixelated|animated visual novel|coding)\b",re.I)
known=base.excluded_keys()
for fn in ("r4-specific-pitch-candidates.json","r5-kickstarter-purpose-candidates.json",
           "r5-kickstarter-localized-candidates.json","r5-mendeley-technology-open.json",
           "r5-kickstarter-specific-functions.json"):
    known.update(r["native_id"] for r in json.loads((here/fn).read_text()))
for fn in ("r4-legacy-decisions.json","r4-current-decided.json","r3-prior-run-decision-keys.json"):
    known.update(json.loads((here/fn).read_text()))
observations=defaultdict(dict)
source_conflicts=defaultdict(set)
stats=Counter()
prefix="https://github.com/dacobri/Kickstarter_ML/blob/f16521784bbfde2a1ef6c947e4a2c833cc55ec6a/"
for path,bytes_expected,digest in json.loads((here/"dacobri-tree.json").read_text()):
    filename=here/Path(path).name
    if not filename.is_file():
        continue
    raw=filename.read_bytes()
    if len(raw)!=bytes_expected or hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest()!=digest:
        stats["non_original_shards"]+=1
        continue
    stats["verified_shards"]+=1
    r=csv.DictReader(StringIO(raw.decode("utf-8-sig"),newline=""))
    for row in r:
        slug=(row.get("slug") or "").casefold()
        if slug not in all_slugs:
            continue
        try:
            nid=int(row["id"])
            dt=datetime.fromtimestamp(int(row["launched_at"]),timezone.utc)
            deadline=datetime.fromtimestamp(int(row["deadline"]),timezone.utc)
            creator=json.loads(row["creator"])
            src=json.loads(row["urls"])["web"]["project"]
            route=normalize(src)
            creator_names={str(creator.get("id","")),str(creator.get("slug") or "").casefold()}
            candidate_routes={route}|{"/projects/"+k+"/"+slug for k in creator_names if k}
        except (ValueError,TypeError,KeyError,OverflowError,UnicodeError):
            continue
        if not route or not 2010<=dt.year<=2026 or dt>=datetime(2026,12,4,tzinfo=timezone.utc) or row["state"] not in outcomes:
            continue
        for match_route in candidate_routes&source_by_route.keys():
            source_conflicts[match_route].add(nid)
            for rawRow in source_by_route[match_route]:
                i,title,plat,raised,until,released,actual=rawRow
                try:
                    closed=datetime.strptime(until,"%d/%m/%Y").date()
                except (ValueError,TypeError):
                    continue
                if abs((deadline.date()-closed).days)>1:
                    continue
                full=row["name"]+" "+row["blurb"]
                match=video_guard.search(full)
                record={"platform":"Kickstarter","native_id":nid,"launch_year":dt.year,
                   "launch_utc":dt.isoformat(),"title":row["name"],"pitch":row["blurb"],
                   "canonical_url":"https://www.kickstarter.com"+route,"outcome_as_reported":row["state"],
                   "source_url":f"{prefix}{path}#L{r.line_num}",
                   "source_locator":{"physical_last_csv_line":r.line_num,"archive_member":path,
                    "archive_blob_git_sha":digest},
                   "supplemental_source":{"source_ref":sheet,"tab":"Feuille1","row":i,"content_title":title,
                    "named_distribution_platform":plat,"listed_end_date":until,"listed_release":released,
                    "listed_campaign":actual,
                    "identity_rule":"same_campaign_path" if match_route==route else "same_exact_campaign_slug_and_archived_creator_id_or_handle"},
                   "source_category":json.loads(row["category"]).get("slug"),
                   "protected_scope":bool(rpg_guard.search(full)),
                   "digital_evidence":match.group() if match else None}
                slot=nid,dt.isoformat()
                observed=observations[match_route].get(slot)
                if observed is None or len(record["pitch"])>len(observed["pitch"]):
                    observations[match_route][slot]=record
unique={}
for route,items in observations.items():
    if len(items)!=1 or len(source_conflicts[route])!=1:
        stats["unresolved_native_overlap"]+=1
        continue
    row=next(iter(items.values()))
    stats["unique_route_and_deadline_matches"]+=1
    nid=row["native_id"]
    if nid in known:
        stats["known_or_reserved"]+=1
        continue
    if nid in unique and unique[nid]["launch_utc"]!=row["launch_utc"]:
        stats["unresolved_native_launch_dates"]+=1
        continue
    unique.setdefault(nid,row)
rows=sorted(unique.values(),key=lambda r:(r["launch_year"],r["native_id"]))
out,held=[],[]
for r in rows:
    x=r["supplemental_source"]
    if (r["protected_scope"] or not isinstance(x["named_distribution_platform"],str)
        or not platform_guard.search(x["named_distribution_platform"])
        or len(r["pitch"])<35):
        held.append(dict(r,reason="Missing explicit distribution evidence, pitch too short or mixed campaign media."))
        continue
    if r["digital_evidence"] and r["source_category"]=="games/video games":
        r.update(status="excluded",rule_id="native_video_game_offer_with_independent_named_distribution",
                 basis="The native campaign names a digital format or software-game property and the date-matched independent list names a concrete computer, console, mobile or storefront distribution platform.")
        out.append(r)
    else:
        held.append(dict(r,reason="Independent platform known but archived creator text still needs adjudication."))
stats["sheet_distinct_eligible_routes"]=len(source_by_route)
stats["joined_unreviewed_native_ids"]=len(rows)
stats["first_rule_candidates"]=len(out)
(here/"r5-dupire-candidates.json").write_text(json.dumps({"statistics":stats,"candidates":out,"held":held},ensure_ascii=False))
print(json.dumps(stats))
