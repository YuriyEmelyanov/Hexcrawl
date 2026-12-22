"""Adjudicate unclosed exact native Kickstarter IDs across matching source exports."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
from decimal import Decimal
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit

import review_concrete_categories
import review_direct_board_game_formats
import review_direct_creator_formats
import review_authored_deliverables
import review_genre_specific_deliverables
import review_csv
import review_new_native_snapshots as ns
import review_professional_source_purposes
from review_join import normalize

ROOT=Path(__file__).parent
ORIGINS={
 "m-s-grab": ("m-s-grab/crowdfunding_research","bfe80abfc02517b1f8780f7069654d475138eb9c","data/"),
 "andrei": ("andrei-chiana/big_data_kickstarter_project","6567219fd222c32235a71533903d86cdc94e7e3a","data/"),
 "hanyu": ("hanyujiangg/NLP-analysis-on-Kickstart-Projects","5db3a08794f2e7bd519a3c87555b875e838861b8","src/LDA-recommender/dataSmall/"),
}
PROTECTED_GEOMETRY=re.compile(r"\b(?:hex[ -]?crawl|regional hex|hex[ -]based|"
                             r"hexagonal maps?|hex maps?|wilderness (?:exploration|hexcrawl)|"
                             r"wilderness hex|overland hex|west[ -]marches|point[ -]?crawl)\b",re.I)
PRIMARY_TABLETOP=re.compile(r"\b(?:rpg|game|role[ -]play\w*|ttrpg|adventure|campaign|maps?)\b",re.I)

def parse(raw,line):
    record=raw["id"].strip()
    if not re.fullmatch(r"[1-9][0-9]{0,9}(?:\.0+)?",record):
        return None
    original_time=raw["launched_at"].strip()
    if re.fullmatch(r"\d+(?:\.0+)?",original_time):
        stamp=str(int(Decimal(original_time)))
    elif re.match(r"^20\d\d-\d\d-\d\d[T ]",original_time):
        x=datetime.fromisoformat(original_time.replace(" UTC","+00:00"))
        if x.tzinfo is None:
            return None
        stamp=x.astimezone(timezone.utc).isoformat()
    else:
        return None
    pitch=(raw.get("blurb") or "").strip()
    name=(raw.get("name") or "").strip()
    try:
        cat=json.loads(raw["category"])["slug"].lower()
        link=json.loads(raw["urls"])["web"]["project"]
        p=urlsplit(link)
        url=urlunsplit(("https",p.netloc.lower(),p.path,"",""))
    except (ValueError,TypeError,KeyError):
        return None
    try:
        stamp_time=datetime.fromtimestamp(int(stamp),timezone.utc) if stamp.isdigit() else datetime.fromisoformat(stamp)
    except (ValueError,OverflowError,OSError):
        return None
    out=raw.get("state","")
    if not name or not url or stamp_time.year not in range(2010,2027) or stamp_time>=datetime(2026,12,4,tzinfo=timezone.utc):
        return None
    return (int(Decimal(record)),name,stamp,pitch,cat,raw.get("slug") or p.path.split("/")[-1],url,out,line)

def assess(title,pitch,category):
    if PROTECTED_GEOMETRY.search(title+" "+pitch) and PRIMARY_TABLETOP.search(title+" "+pitch):
        return None,"possibly regional. Review original creator text"
    for classifier in (review_direct_board_game_formats.exclusion,
                       ns.exclusion, review_direct_creator_formats.exclusion,
                       review_authored_deliverables.exclusion,
                       review_genre_specific_deliverables.exclusion):
        result,basis=classifier(title,pitch,category)
        if result:
            return result,basis
    if category:
        result,basis=review_professional_source_purposes.classify(
            title,pitch,"",category.split("/",1)[0].title())
        if result:
            return result,f"{basis['product']} | {basis['purpose']}"
    return None,"no distinct original deliverable established by pitch"

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin",choices=ORIGINS)
    parser.add_argument("output",type=Path)
    parser.add_argument("files",type=Path,nargs="+")
    parser.add_argument("--prior",type=Path,nargs="*",default=[])
    args=parser.parse_args()
    owner,ref,folder=ORIGINS[args.origin]
    base=f"https://github.com/{owner}/blob/{ref}/{folder}"
    known,known_routes=ns.load_registry(args.prior)
    legacy_rows=json.loads((ROOT.parent/"dedup-source/x4.json").read_text())
    legacy_names={(r.get("year"),normalize(r.get("title") or "")) for r in legacy_rows.values()}
    inventory={}
    reviews,pending,priority,audit=[],[],[],[]
    loaded_rows={}
    all_variants=defaultdict(set)
    all_route_ids=defaultdict(set)
    csv.field_size_limit(2*1024*1024)
    for path in args.files:
        name=path.name.removeprefix("andrei-").removeprefix("hanyu-")
        source=base+name
        counts=Counter()
        input_rows=[]
        with path.open(encoding="utf-8-sig",newline="") as stream:
            reader=csv.DictReader(stream)
            while True:
                locator=reader.line_num+1
                raw=next(reader,None)
                if raw is None:
                    break
                counts["physical_csv_records"]+=1
                p=parse(raw,locator)
                if p is None:
                    counts["no_eligible_identity_and_launch"]+=1
                    continue
                id,title,stamp,pitch,category,slug,url,out,_=p
                if stamp.isdigit():
                    yr=datetime.fromtimestamp(int(stamp),timezone.utc).year
                else:
                    yr=datetime.fromisoformat(stamp).year
                if id in known:
                    counts["known_native_id"]+=1
                    continue
                if (yr,normalize(title)) in legacy_names:
                    counts["possible_legacy_alias"]+=1
                    continue
                all_variants[id].add((stamp,review_csv.route(url)))
                all_route_ids[review_csv.route(url)].add(id)
                input_rows.append(p)
                counts["input_eligible_rows"]+=1
        loaded_rows[source]=input_rows
        inventory[source]=counts
    for source,input_rows in loaded_rows.items():
        incoming=[i for i in input_rows if len(all_variants[i[0]])==1 and len(all_route_ids[review_csv.route(i[6])])==1]
        inventory[source]["identity_conflicts"]+=len(input_rows)-len(incoming)
        review_csv.exclusion=assess
        decided,held,omitted=review_csv.publication_rows(source,incoming,known,known_routes)
        inventory[source]["reviewed"]=len(decided)
        inventory[source]["unresolved"]=len(held)
        inventory[source].update(omitted)
        assert not {r["native_id"] for r in reviews}&{r["native_id"] for r in decided}
        reviews.extend(decided)
        original_by_id={i[0]:i for i in incoming}
        audit.extend([[r["native_id"],original_by_id[r["native_id"]][3]] for r in decided])
        for r in held:
            src=original_by_id[r["native_id"]]
            if PROTECTED_GEOMETRY.search(src[1]+" "+src[3]):
                priority.append({**r,"author_blurb":src[3]})
            pending.append([r["native_id"],r["launch_year"],src[-1],r.get("reason"),source])
        known.update(r["native_id"] for r in decided)
    picked={r["native_id"] for r in reviews}
    remaining={}
    for row in pending:
        if row[0] not in picked:
            remaining.setdefault(row[0],row)
    result={"inventory":inventory,"rows":reviews,"pending":list(remaining.values()),
            "priority":list({r["native_id"]:r for r in priority if r["native_id"] not in picked}.values()),
            "audit":audit}
    args.output.write_text(json.dumps(result,ensure_ascii=False))
    print(json.dumps({"inventory":inventory,"reviewed_unique":len(reviews),
                      "pending_unique":len(remaining),"regional_priority":len(result["priority"]),
                      "by_status":Counter(r["status"] for r in reviews)},ensure_ascii=False))

if __name__=="__main__":
    main()
