"""Review archived original Kickstarter campaign pitches from the February 2026 export."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit

from review_new_native_snapshots import load_registry
from review_genre_specific_deliverables import clean
from review_join import normalize
from review_csv import MIXED_BUNDLE
from review_direct_software_execution import rule as digital
from review_direct_physical_application import rule as equipment
from review_direct_materials_and_production import rule as clothing
from review_direct_authored_publication import rule as books
from review_creator_specific_public_deliverables import review as deliverables
from review_creator_literal_subject import review as subjects
from review_creator_specific_operations import review as operation
from review_concrete_categories import exclusion as concrete_offer
from review_pinned_native_archives import assess as pinned_offer
from review_direct_board_game_formats import exclusion as specific_board_game
from review_console_and_publications import exclusion as console
from review_authored_deliverables import exclusion as authored

ARCHIVE="https://github.com/dacobri/Kickstarter_ML/blob/f16521784bbfde2a1ef6c947e4a2c833cc55ec6a/data/Kickstarter_2026-02-12T03_20_22_018Z"
ROOT=Path(__file__).parent
STATES={"successful","failed","canceled","cancelled","suspended","live"}
HOLD=re.compile(
 r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|"
 r"worldbuilding|world[ -]building|kingdom[ -]building|handbook for game\w*|"
 r"overland (?:exploration|travel|maps?|encounters?)|"
 r"regional maps?|point[ -]?crawl|hexcrawls?|wilderness (?:travel|exploration)|"
 r"roleplaying game setting|campaign setting|"
 r"maps?|mapping|mapmaker|cartograph\w*|"
 r"print[ -](?:and[ -]|to[ -])play|duo (?:of |game)|"
 r"adventure module|digital and physical edition|"
 r"virtual tabletop|tabletop (?:worldbuilding|tools?)|"
 r"gamebook|interactive (?:novel|fiction|book|map|campaign)|"
 r"choose your own (?:adventure|story)|"
 r"also (?:funding|includes?)|bonus (?:game|module|map)|"
 r"on your favourite tabletop|for your next campaign)\b",re.I)
RPG=re.compile(r"\b(?:RPGs?|TTRPGs?|role[ -]?play\w*|Dungeons & Dragons|"
 r"Dungeons and Dragons|D\s*&\s*D|OSE|OSR|Pathfinder|Dungeon Crawl Classics|"
 r"Shadowdark|GURPS|Mothership RPG|LARP|VTT|GM screen|Dungeon Masters?)\b",re.I)
ACCEPT_FALLBACK={"E:explicit_media_deliverable","E:explicit_consumer_craft",
                 "E:explicit_production_format","E:specified_digital_game"}


def rule(title,pitch,category):
    if len(pitch)<29 or len(pitch.split())<5:
        return None,None,"short_or_empty_original_pitch"
    combined=title+" "+pitch
    if HOLD.search(combined) or MIXED_BUNDLE.search(combined):
        return None,None,"protected_regional_geometry_or_mixed_deliverable"
    if RPG.search(combined):
        decided,basis=digital(title,pitch,category)
        if decided and re.search(r"\b(?:iOS|Android|RPG Maker|Steam|Unity|PC |Nintendo|PlayStation)\b",basis,re.I):
            return decided,basis,None
        if category=="games/tabletop games":
            result,basis=specific_board_game(title,pitch,category)
            if result and result=="E:specified_dice_accessory_material":
                return result,basis,None
        return None,None,"protected_tabletop_roleplaying_offer"
    for classify in (operation,subjects,deliverables,books,clothing,equipment,
                     digital,specific_board_game,console,authored,concrete_offer):
        status,basis=classify(title,pitch,category)
        if status:
            return status,basis,None
    status,basis=pinned_offer(title,pitch,category)
    if status in ACCEPT_FALLBACK:
        # Accept the named independent product only when it is present in the creator pitch.
        if isinstance(basis,str) and basis.casefold() in pitch.casefold():
            return status,basis,None
    return None,None,"independent_funded_product_unresolved"


def original_rows(cfg, inputs, counts):
    for path in inputs:
        original=cfg.get(path.name,path.name)
        src=f"{ARCHIVE}/{original}"
        with path.open(encoding="utf-8-sig",newline="") as stream:
            rdr=csv.DictReader(stream)
            while True:
                locator=rdr.line_num+1
                r=next(rdr,None)
                if r is None:
                    break
                counts["physical_csv_records"]+=1
                try:
                    native=int(r["id"])
                    timing=datetime.fromtimestamp(int(r["launched_at"]),timezone.utc)
                    category=json.loads(r["category"])["slug"].lower()
                    launch_state=r["state"].strip().lower()
                    parsed=urlsplit(json.loads(r["urls"])["web"]["project"])
                    route=urlunsplit(("https",parsed.netloc.lower(),parsed.path.rstrip("/"),"",""))
                    title=clean(r["name"])
                    pitch=clean(r["blurb"] or "")
                    slug=(r.get("slug") or "").lower()
                except (KeyError,ValueError,TypeError,OverflowError,OSError,AttributeError):
                    counts["missing_or_invalid_original_key_or_metadata"]+=1
                    continue
                if native<=0 or not title or timing.year not in range(2010,2027) or timing>=datetime(2026,12,4,tzinfo=timezone.utc) or launch_state not in STATES:
                    counts["no_eligible_original_launch"]+=1
                    continue
                if parsed.netloc.lower() not in ("www.kickstarter.com","kickstarter.com") or not parsed.path.startswith("/projects/") or (slug and not route.lower().endswith("/"+slug)):
                    counts["non_native_or_conflicting_project_route"]+=1
                    continue
                yield native,title,timing,category,launch_state,route,pitch,src,locator


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("inputs",nargs="+",type=Path)
    parser.add_argument("--prior",nargs="+",required=True,type=Path)
    parser.add_argument("--sample-file-name-map",type=Path)
    args=parser.parse_args()
    prior,known_routes=load_registry(args.prior)
    extra_legacy=json.loads((ROOT.parent/"dedup-source/x4.json").read_text())
    legacy_names={normalize(t.get("title","")) for t in extra_legacy.values()}
    names={} if not args.sample_file_name_map else json.loads(args.sample_file_name_map.read_text())
    counts=Counter()
    native=defaultdict(list)
    routes=defaultdict(set)
    for rec in original_rows(names,args.inputs,counts):
        id,title,stamp,cat,state,route,pitch,src,loc=rec
        routes[route].add(id)
        if id in prior:
            counts["known_native_id_rows"]+=1
            continue
        if normalize(title) in legacy_names or any(route.lower().endswith("/"+u.rsplit("/",1)[-1].lower()) for u in known_routes):
            counts["possible_legacy_campaign_alias"]+=1
            continue
        native[id].append(rec)
    decided=[]
    pending=[]
    audit=[]
    category_count=Counter()
    for key,rows in native.items():
        first=rows[0]
        if len({(r[2],r[5],normalize(r[1])) for r in rows})!=1 or len(routes[first[5]])!=1:
            pending.append([key,first[7],first[8],"conflicting_identity_or_original_launch"])
            continue
        counts["eligible_unique_after_dedup"]+=1
        counts["additional_duplicate_rows"]+=len(rows)-1
        category_count[first[3].split("/",1)[0]]+=1
        decisions=[(v,rule(v[1],v[6],v[3])) for v in rows]
        if len({d[1] for v,d in decisions})>1:
            pending.append([key,first[7],first[8],"different_pitches_or_unsettled_outcomes"])
            continue
        rec,(status,basis,reason)=decisions[0]
        if not status:
            pending.append([key,rec[7],rec[8],reason])
            continue
        id,title,stamp,cat,state,route,pitch,src,loc=rec
        decided.append({"platform":"Kickstarter","native_id":id,"title":title,
                        "launch_year":stamp.year,"launch_utc":stamp.isoformat().replace("+00:00","Z"),
                        "status":status,"basis":"Original creator pitch identifies the funded offer ("+str(basis)+").",
                        "source_url":f"{src}#L{loc}","source_locator":{"physical_csv_line":loc},
                        "canonical_url":route,"archived_category":cat,"outcome_as_reported":state})
        audit.append([key,pitch])
    out={"counts":counts,"by_category":category_count,"rows":decided,"pending":pending,"audit":audit,
         "status_histogram":Counter(x["status"] for x in decided)}
    args.output.write_text(json.dumps(out,ensure_ascii=False))
    print({k:v if k not in ("rows","pending","audit") else len(v) for k,v in out.items()},flush=True)


if __name__=="__main__":
    csv.field_size_limit(3*1024*1024)
    main()
