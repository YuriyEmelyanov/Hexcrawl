"""Reconcile historical Kickstarter records against the saved native launch population."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import gzip
import io
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import unquote, urlsplit
import zipfile

import reconcile

OUTCOMES = {"successful", "failed", "canceled", "cancelled", "suspended", "live", "purged"}
CORPUS = Path("agent-work/research/crowdfunding/project-throughput")
BASELINE = CORPUS / "2026-12-20-172507-launch-summary.json"
BASELINE_COUNTS = CORPUS / "2026-12-22-092442-crowdfunding-source-recovery/population-minimum.json"
CENSUS_2016 = Path("agent-work/research/crowdfunding/2026-12-20-161543-kickstarter-2016-commoncrawl.json")
ID_URL = re.compile(r"/projects/[^/]+/[^/]+$", re.I)

def normalize(text):
    return " ".join(re.sub(r"[^\w]+"," ",unicodedata.normalize("NFKC",text).casefold()).split())

def path_for(url):
    loc=urlsplit(url)
    if loc.hostname not in {"www.kickstarter.com","kickstarter.com"} or not ID_URL.fullmatch(loc.path.rstrip("/")):
        return ""
    return unquote(loc.path.rstrip("/")).casefold()

def parse_stamp(value):
    try:
        if str(value).isdigit():
            return datetime.fromtimestamp(int(value),timezone.utc)
        return datetime.fromisoformat(value.replace(" UTC","+00:00")).astimezone(timezone.utc)
    except (AttributeError,ValueError,TypeError,OverflowError,OSError):
        return None

def records(path):
    with gzip.open(path,"rt",encoding="utf-8") as file:
        for i,line in enumerate(file,1):
            try:
                raw=json.loads(line)
            except ValueError as exc:
                raise ValueError(f"{path}: line {i}") from exc
            packet=raw.get("data") or raw
            if not isinstance(packet,dict):
                continue
            for j,row in enumerate(packet.get("projects") or [packet]):
                yield i,j,row

def load_ids(repo,max_year):
    year_ids=defaultdict(set)
    sources=[]
    for p in (repo/CORPUS).rglob("ks-*.tsv.gz"):
        year=int(p.name.removesuffix(".tsv.gz").rsplit("-",1)[1])
        if year > max_year:
            continue
        with gzip.open(p,"rt") as ledger:
            for line in ledger:
                n=line.split("\t",1)[0].strip()
                if n.isdigit():
                    year_ids[year].add(int(n))
        sources.append(str(p.relative_to(repo)))
    base=json.loads((repo/BASELINE).read_text())["kickstarter"]["years"]
    assert {y:len(ids) for y,ids in year_ids.items()} == {int(y):r["observed_unique"] for y,r in base.items() if int(y)<=max_year}
    return year_ids,sorted(sources)

def archive_origin(record,cutoff):
    native=record.get("id")
    src=((record.get("urls") or {}).get("web") or {}).get("project") or ""
    if not str(native).isdigit() or not (route:=path_for(src)):
        return None
    stamp=parse_stamp(record.get("launched_at"))
    if not stamp or not 2010<=stamp.year<=cutoff.year or stamp >= cutoff or record.get("state") not in OUTCOMES:
        return None
    return int(native),src,route,stamp

def extract(args):
    cutoff=datetime.fromisoformat(args.archive_end).replace(tzinfo=timezone.utc)
    years, ledgers=load_ids(args.repo,cutoff.year)
    known_by_id={n:y for y,ids in years.items() for n in ids}
    _, review_history=reconcile.replay(args.repo,args.previous)
    reviewed={n for p,n in review_history if p=="Kickstarter"}
    reviewed.update(json.load(gzip.open(args.historical_credited_native,"rt")))
    tsv_known=set(known_by_id)
    all_reviews_routes={}
    for _, report in reconcile.checkpoint_chain(args.repo,args.previous):
        for ref in report.get("decision_refs",[]):
            if not ref.endswith((".ndjson",".ndjson.gz")):
                continue
            for row in reconcile.read(args.repo/ref):
                key,url=reconcile.record_identity(row,ref)
                if key[0]=="Kickstarter" and (r:=path_for(url)):
                    all_reviews_routes[r]=key[1]
    prior_text=defaultdict(dict)
    for path in args.prior:
        for row in map(json.loads,path.open()):
            nid=row.get("native_id")
            if nid in reviewed:
                continue
            stamp=parse_stamp(row.get("launch_utc"))
            route=path_for(row.get("canonical_url") or "")
            for name in ("pitch","blurb"):
                pitch=(row.get(name) or "").strip()
                if pitch:
                    prior_text[nid].setdefault(normalize(pitch),{"text":pitch,"file":path.name,
                                          "row":row.get("source_line") or row.get("source_csv_line"),
                                          "launch":stamp.isoformat() if stamp else None,"route":route})
            for text in row.get("alternate_offer_texts",[]):
                prior_text[nid].setdefault(normalize(text),{"text":text,"file":path.name,
                                          "launch":stamp.isoformat() if stamp else None,"route":route})
    baseline_routes={}
    baseline_days={}
    route_collision=set()
    with zipfile.ZipFile(args.april) as z, z.open(z.namelist()[0]) as blob:
        for row in csv.DictReader(io.TextIOWrapper(blob,encoding="utf-8-sig")):
            if not str(row.get("id")).isdigit() or not (route:=path_for(row.get("project_url") or "")):
                continue
            nid=int(row["id"])
            date=parse_stamp(row.get("launched_at"))
            if not date:
                continue
            if baseline_routes.setdefault(route,nid)!=nid:
                route_collision.add(route)
            baseline_days.setdefault(nid,set()).add(date.date().isoformat())
    archive=json.loads((args.repo/CENSUS_2016).read_text())
    for item in archive.get("archive_ledger",[]):
        r=item.get("route","").strip().casefold()
        for attempt in item.get("capture_attempts",[]):
            if attempt.get("error"):
                continue
            for n in attempt.get("native_ids",[]):
                if str(n).isdigit() and baseline_routes.setdefault(r,int(n))!=int(n):
                    route_collision.add(r)
    unrolled={}
    ambiguous=set()
    source_route={}
    stats=Counter()
    for i,j,row in records(args.source):
        stats["raw_records"]+=1
        if not (origin:=archive_origin(row,cutoff)):
            stats["missing_original_identity_or_date_outside_scope"]+=1
            continue
        native,src,route,stamp=origin
        if source_route.setdefault(route,native)!=native:
            route_collision.add(route)
        if native in unrolled:
            stats["repeated_rows"]+=1
            other=unrolled[native]
            if other["launch_utc"]!=stamp.isoformat() or path_for(other["canonical_url"])!=route:
                ambiguous.add(native)
            continue
        cat=row.get("category") or {}
        title=(row.get("name") or "").strip()
        pitch=(row.get("blurb") or "").strip()
        if not title:
            stats["untitled_rows"]+=1
            continue
        profile=row.get("profile") or {}
        unrolled[native]=dict(platform="Kickstarter",native_id=native,launch_utc=stamp.isoformat(),canonical_url=src,
                              title=title,pitch=pitch,state=row.get("state"),
                              category=cat.get("slug","") if isinstance(cat,dict) else str(cat),
                              subcategory=cat.get("name","") if isinstance(cat,dict) else "",
                              profile_blurb=profile.get("blurb") if isinstance(profile,dict) else None,
                              source_capture=args.source.name,source_line=i,source_row_in_line=j,
                              source_url=args.url)
    old=json.loads((args.repo/BASELINE_COUNTS).read_text())
    adjusted={x["year"]:x["matched_native_census"] for k in old["per_platform"] if k["platform"]=="Kickstarter"
              for x in k["archive_census_years"]}
    candidates, new_by_year, holds, novel_text, input_counts= [],defaultdict(list),[],[],Counter()
    for n,row in unrolled.items():
        route=path_for(row["canonical_url"])
        stamp=row["launch_utc"]
        year=int(stamp[:4])
        prior_year=known_by_id.get(n)
        other_id=baseline_routes.get(route,all_reviews_routes.get(route,n))
        if (n in ambiguous or route in route_collision or other_id!=n or
            (prior_year and prior_year!=year) or (n in baseline_days and baseline_days[n]!={stamp[:10]})):
            holds.append(dict(row,reason="native_identity_route_or_launch_date_conflict"))
            stats["identity_conflicts"]+=1
            continue
        input_counts[year]+=1
        if n not in tsv_known and n not in reviewed:
            new_by_year[year].append({k:row[k] for k in ("platform","native_id","launch_utc","canonical_url","state","title","source_capture","source_line","source_row_in_line","source_url")})
        if n in reviewed or route in all_reviews_routes:
            stats["review_already_saved_by_native_id_or_route"]+=1
            continue
        if len(re.findall(r"[^\W\d_]+",row["pitch"]))<6 or normalize(row["title"])==normalize(row["pitch"]):
            stats["insufficient_original_pitch"]+=1
            continue
        seen=prior_text.get(n,{})
        if normalize(row["pitch"]) in seen:
            stats["creator_pitch_already_available"]+=1
            continue
        exact=[x for x in seen.values() if x["launch"]==stamp and x["route"]==route]
        if seen and not exact:
            holds.append(dict(row,reason="no_exact_route_and_start_match_for_alternate_creator_text"))
            stats["alternate_identity_not_confirmed"]+=1
            continue
        row["alternate_offer_texts"]=[x["text"] for x in exact]
        row["alternate_evidence"]=[{k:v for k,v in x.items() if k!="text"} for x in exact]
        row["enrichment_type"]="new_creator_pitch_variant" if exact else "creator_pitch_unavailable_in_local_residual"
        novel_text.append(row)
        stats[row["enrichment_type"]]+=1
    population,credited={},0
    population_options=[]
    for year, rows in sorted(new_by_year.items()):
        prior_min=max(len(years[year]),adjusted.get(year,0))
        applicable_count=max(0,len(years[year])+len(rows)-prior_min)
        if year in adjusted:
            # The independent stronger year count is not a complete native-key union.
            # Raise its floor only when the new explicitly keyed union is larger.
            population_options.extend(dict(x,year_reported=year,population_status="overlap_with_stronger_annual_census_unresolved") for x in rows)
        else:
            population_options.extend(dict(x,year_reported=year,population_status="new_exact_native_id_outside_published_union") for x in rows)
        credited+=applicable_count
        population[year]={"prior_year_floor":prior_min,"prior_keyed":len(years[year]),
                          "source_ids_absent_from_original_keyed_union":len(rows),
                          "new_keyed_union":len(years[year])+len(rows),
                          "increase":applicable_count}
    eligible_ids={r["native_id"] for r in population_options if r["population_status"]=="new_exact_native_id_outside_published_union"}
    for row in novel_text:
        if row["native_id"] in tsv_known or row["native_id"] in eligible_ids:
            candidates.append(row)
        else:
            holds.append(dict(row,reason="population_overlap_with_prior_independent_year_census"))
    for name,rows in [("variant-screen-input",candidates),("variant-population-provenance",population_options),
                      ("variant-input-holds",holds)]:
        with (args.out/(name+".ndjson")).open("w") as f:
            for row in rows:
                print(json.dumps(row,ensure_ascii=False),file=f)
    audit={"raw_counts":stats,"valid_distinct_by_year":input_counts,"review_candidates":len(candidates),
           "held_records":len(holds),"population_by_year":population,"population_delta":credited,
           "baseline_union_ref":str(BASELINE),"baseline_per_year_census_ref":str(BASELINE_COUNTS),
           "baseline_native_ledger_refs":ledgers,"snapshot_url":args.url}
    (args.out/"variant-source-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({k:v for k,v in audit.items() if k!="baseline_native_ledger_refs"},ensure_ascii=False))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo",type=Path)
    parser.add_argument("previous",type=Path)
    parser.add_argument("source",type=Path)
    parser.add_argument("url")
    parser.add_argument("april",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("prior",nargs="+",type=Path)
    parser.add_argument("--archive-end",required=True)
    parser.add_argument("--historical-credited-native",type=Path,required=True)
    extract(parser.parse_args())
if __name__=="__main__":
    main()
