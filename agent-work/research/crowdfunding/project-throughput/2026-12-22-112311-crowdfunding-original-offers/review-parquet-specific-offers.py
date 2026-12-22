"""Resolve a pinned original-text parquet with an independent native UTC launch-date archive."""
import argparse
import review_console_and_publications
import review_realworld_uses
import review_named_offers
import review_digital_distribution
import review_narrative_formats
import review_explicit_premises
from collections import Counter, defaultdict
import csv
from datetime import date
import gzip
import json
from pathlib import Path
import re
from review_csv import route
from review_join import normalize
from review_new_native_snapshots import load_registry
from review_pinned_native_archives import assess, PROTECTED_GEOMETRY, PRIMARY_TABLETOP
from review_direct_board_game_formats import PROTECT
from review_csv import MIXED_BUNDLE

PITCH_URL = "https://drive.google.com/file/d/1Q0QBVG7TyS1NwmDCPn0Oyk5NQy9E-2F_/view"
PITCH_SUM = "2329fa27a8dcf20e6778ad7a084a2d12781972863c1899e701774fa472559745"
DATE_URL = ("https://github.com/edoardobruno/Kickstarter-predictive-analysis-of-campaigns-crowdfunding/"
            "blob/356eafb4c8c1175d323f2b9e2a5a631142c34158/"
            "dataset/02.dataset_dicotomico/Kickstarter_2024-12_variabili_dicotomico.csv")
FIRST_DAY = date(2010,1,1)
STOP = date(2026,12,4)
DIGEST = "source pinned. row ordinal is 1-based data row"
KNOWN_FILES = Path(__file__).parent
CANCELING = re.compile(r"\b(?:Relaunch|Canceled|Cancelled|Suspended)\b",re.I)

def as_date(s):
    try:
        return date.fromisoformat(s[:10])
    except (ValueError,TypeError):
        return None

def category(r):
    main=(r.get("slug_category") or "").strip().lower()
    sub=(r.get("slug_sub-category") or "").strip().lower()
    return main+"/"+sub if sub else main+"/"

def native_date_archive(path):
    dates=defaultdict(set)
    counts=Counter()
    with path.open(encoding="utf-8-sig",newline="") as s:
        rows=csv.DictReader(s)
        while True:
            line=rows.line_num+1
            r=next(rows,None)
            if r is None:break
            counts["physical_csv_records"]+=1
            if (r.get("id") or "").isdigit():
                native_id=int(r["id"])
                value,created=as_date(r.get("launched_at")),as_date(r.get("created_at"))
                if value and created and FIRST_DAY<=value<STOP and created<=value:
                    dates[native_id].add((value,created,category(r),line))
                    continue
            counts["missing_or_unusable_original_dates"]+=1
    counts["unique_native_id_with_valid_date"]=len(dates)
    return dates,counts

def title_key(s):
    return normalize(CANCELING.sub("",s or ""))

def specific_offer(name,pitch,category):
    classifiers=(review_digital_distribution.exclusion,
                 review_console_and_publications.exclusion,
                 review_named_offers.exclusion,
                 review_realworld_uses.exclusion,
                 review_narrative_formats.exclusion,
                 review_explicit_premises.exclusion)
    for classify in classifiers:
        outcome,basis=classify(name,pitch,category)
        if outcome:
            return outcome,basis
    return None,"no distinct product from expanded creator text rules"

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original",type=Path)
    parser.add_argument("dates",type=Path)
    parser.add_argument("outdir",type=Path)
    parser.add_argument("--prior",type=Path,nargs="*",default=[])
    parser.add_argument("--date-url",default=DATE_URL)
    parser.add_argument("--csv-member")
    args=parser.parse_args()
    args.outdir.mkdir(exist_ok=True,parents=True)
    dates,date_counts=native_date_archive(args.dates)
    known,_=load_registry(args.prior)
    legacy_rows=json.loads((KNOWN_FILES.parent/"dedup-source/x4.json").read_text())
    legacy_names={(r.get("year"),title_key(r.get("title"))) for r in legacy_rows.values()}
    texts=defaultdict(dict)
    counts=Counter()
    identities=set()
    seen_known=set()
    no_join={}
    with args.original.open() as s:
        for record in s:
            counts["parquet_physical_rows"]+=1
            row,native,name,blurb,kind,state,created,deadline,is_launched=json.loads(record)
            if not isinstance(native,int) or native<=0 or not name:
                counts["no_native_identity"]+=1
                continue
            identities.add(native)
            if native in known:
                seen_known.add(native)
                continue
            dt=as_date(created)
            if native not in dates:
                no_join.setdefault(native,[native,row,"no_verified_utc_launch"])
                continue
            variants=texts[native]
            key=(name.strip(),(blurb or "").strip(),kind,dt)
            if key not in variants:
                variants[key]=[row,set()]
            variants[key][1].add(state)
    counts["parquet_unique_native_id"]=len(identities)
    counts["already_decided_unique_native_id"]=len(seen_known)
    counts["open_without_independent_launch"]=len(no_join)
    pending=list(no_join.values())
    reviews=[]
    by_year=Counter()
    by_category=Counter()
    audit=[]
    priority=[]
    for native,versions in texts.items():
        native_dates=dates[native]
        pairs={(day,created) for day,created,_,_ in native_dates}
        if len(pairs)!=1:
            counts["conflicting_native_dates"]+=1
            pending.append([native,min(v[0] for v in versions.values()),"conflicting_native_dates"])
            continue
        dt,created,cat,line=min(native_dates,key=lambda v:v[-1])
        valid=[(key,v) for key,v in versions.items() if key[-1]==created]
        if len(valid)!=len(versions) or not valid:
            counts["author_to_launch_identity_creation_date_conflict"]+=1
            pending.append([native,min(v[0] for v in versions.values()),"creation_date_differs_between_archives"])
            continue
        if len({title_key(k[0]) for k,_ in valid})>1:
            counts["conflicting_source_titles"]+=1
            pending.append([native,min(v[0] for v in versions.values()),"native_id_multiple_substantially_different_titles"])
            continue
        if any((dt.year,title_key(k[0])) in legacy_names for k,_ in valid):
            counts["possible_legacy_alias"]+=1
            pending.append([native,min(v[0] for v in versions.values()),"possible_legacy_alias"])
            continue
        counts["matched_eligible_open_native_id"]+=1
        by_year[dt.year]+=1
        by_category[cat.split("/",1)[0]]+=1
        if any(PROTECTED_GEOMETRY.search(f"{name} {blurb}") and PRIMARY_TABLETOP.search(f"{name} {blurb}")
               for (name,blurb,_,_),_ in valid):
            k,v=max(valid,key=lambda x:len(x[0][1]))
            priority.append({"native_id":native,"title":k[0],"blurb":k[1],"launch_date_utc":str(dt),
                             "row_number":v[0],"date_evidence_ref":(args.date_url if args.csv_member else f"{args.date_url}#L{line}")})
            pending.append([native,v[0],"regional_or_hex_candidate"])
            continue
        if any(MIXED_BUNDLE.search(f"{name} {blurb}") for (name,blurb,_,_),_ in valid):
            pending.append([native,min(v[0] for v in versions.values()),"mixed_or_unresolved_creator_pitches"])
            continue
        decisions=[]
        any_holdout=False
        for (name,blurb,kind,_),(row,states) in valid:
            status,basis=specific_offer(name,blurb,cat)
            if status is not None:
                decisions.append((row,status,basis,name,blurb,kind))
            elif PROTECT.search(f"{name} {blurb}"):
                any_holdout=True
        if not decisions or any_holdout:
            pending.append([native,min(v[0] for v in versions.values()),"no_clear_author_offer_or_protected_version"])
            continue
        row,status,basis,name,blurb,kind=min(decisions)
        states=sorted(set().union(*(v[1] for _,v in valid)))
        out={"platform":"Kickstarter","native_id":native,"title":name,
             "launch_year":dt.year,"launch_date_utc":str(dt),
             "source_url":PITCH_URL,"source_locator":{"parquet_sha256":PITCH_SUM,
                "row_ordinal":row,"fields":["id","name","blurb","created_at"]},
             "date_evidence_ref":(args.date_url if args.csv_member else f"{args.date_url}#L{line}"),
             "date_source_locator":{"member":args.csv_member,"physical_line":line},
             "source_category":cat,"outcomes_observed":states,"status":status,
             "basis":f"Archived original creator offer ({basis})."}
        reviews.append(out)
        audit.append([native,blurb])
    counts["pending_unique"]=len(pending)
    counts["geometry_priority"]=len(priority)
    counts["classified_unique"]=len(reviews)
    summary={"counts":counts,"date_source_inventory":date_counts,"eligible_open_by_launch_year":by_year,
             "eligible_open_by_source_category":by_category,"by_rule":Counter(r["status"] for r in reviews)}
    print(json.dumps(summary,ensure_ascii=False))
    result={**summary,"rows":reviews,"pending":pending,"priority":priority,"audit":audit}
    (args.outdir/"result.json").write_text(json.dumps(result,ensure_ascii=False))

if __name__=="__main__":
    main()
