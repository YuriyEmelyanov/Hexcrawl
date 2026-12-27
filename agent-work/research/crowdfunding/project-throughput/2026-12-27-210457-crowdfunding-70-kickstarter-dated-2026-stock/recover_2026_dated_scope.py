"""Reconstruct the dated 2026 native scope and recover text at exact archived locators."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys
import re

from assemble_archive import archive_origin, BASELINE, CORPUS, records, parse_stamp
import reconcile

def main(repo, ref, out, *sources):
    root=repo/CORPUS
    original=json.loads((repo/BASELINE).read_text())
    cutoff=parse_stamp(original["source_scope"]["period_end_exclusive_utc"])
    expected=original["kickstarter"]["years"]["2026"]["observed_unique"]
    cutoff_ref=root/"original-2026-cutoff-reconciliation/manifest.json"
    excluded={x["native_id"] for x in json.loads(cutoff_ref.read_text())["exclude_from_all_sprint_counts"]}
    stock=set()
    ledgers=[]
    for f in sorted(root.rglob("ks-*-2026.tsv.gz")):
        ledgers.append(str(f.relative_to(repo)))
        with gzip.open(f,"rt") as s:
            stock.update(int(x.split("\t",1)[0]) for x in s if x.split("\t",1)[0].isdigit())
    before=len(stock)
    stock-=excluded
    if len(stock)!=expected:
        raise ValueError(f"Exact dated population mismatch: {len(stock)} versus saved {expected}")
    additions={}
    add_paths=[]
    for f in sorted(root.glob("*/kickstarter-native-population-*.json.gz")):
        with gzip.open(f,"rt") as s:
            rows=json.load(s)
        kept=[r for r in rows if r["launch_utc"][:4]=="2026" and parse_stamp(r["launch_utc"])<cutoff]
        if kept:
            add_paths.append(str(f.relative_to(repo)))
        for r in kept:
            additions[int(r["native_id"])]=r
    known=stock|additions.keys()
    _, reviewed=reconcile.replay(repo,ref)
    all_prior_ids=set(known)
    for year in range(2010,2026):
        for ledger in root.rglob(f"ks-*-{year}.tsv.gz"):
            with gzip.open(ledger,"rt") as file:
                all_prior_ids.update(int(x.split("\t",1)[0]) for x in file if x.split("\t",1)[0].isdigit())
    for ledger in root.rglob("known-launches-kickstarter*.ndjson"):
        for row in reconcile.read(ledger):
            if str(row.get("native_id") or row.get("id")).isdigit():
                all_prior_ids.add(int(row.get("native_id") or row["id"]))
    unknown={}
    rows_by_id={}
    route_ids={}
    guards=set()
    bad_routes=set()
    counts=Counter()
    for f in sources:
        meta=json.loads(f.with_suffix(".meta.json").read_text())
        for line, ordinal, r in records(f):
            origin=archive_origin(r,cutoff)
            if not origin or origin[3].year!=2026:
                continue
            n,url,route,stamp=origin
            counts["in_scope_rows"]+=1
            if route_ids.setdefault(route,n)!=n:
                bad_routes.add(route)
            if n not in known:
                counts["not_yet_proved_in_known_keyed_union"]+=1
                seen=unknown.setdefault(n,{"sources":{},"signatures":set()})
                seen["signatures"].add((route,stamp))
                seen["sources"].setdefault(f.name,{
                    "platform":"Kickstarter","native_id":n,"canonical_url":url,"launch_utc":stamp.isoformat(),
                    "title":r.get("name"),"state":r["state"],"source_capture":f.name,
                    "source_url":meta["source_url"],"source_line":line,"source_row_in_line":ordinal,
                })
                continue
            if ("Kickstarter",n) in reviewed:
                counts["reviewed_already"]+=1
                continue
            previous=rows_by_id.setdefault(n,(route,stamp,{}))
            if previous[:2]!=(route,stamp):
                guards.add(n)
            title=(r.get("name") or "").strip()
            pitch=(r.get("blurb") or "").strip()
            if len(re.findall(r"[^\W\d_]+",pitch))<6 or not title or title.casefold()==pitch.casefold():
                continue
            profile=r.get("profile") or {}
            cat=r.get("category") or {}
            variant={"platform":"Kickstarter","native_id":n,"canonical_url":url,"launch_utc":stamp.isoformat(),
                     "title":title,"pitch":pitch,"state":r["state"],"category":cat.get("slug",""),
                     "subcategory":cat.get("name",""),"profile_blurb":profile.get("blurb"),
                     "publisher_link":profile.get("link_url"),"source_capture":f.name,"source_url":meta["source_url"],
                     "source_line":line,"source_row_in_line":ordinal}
            previous[2].setdefault((title.casefold(),pitch.casefold()),variant)
    with (out/"dated-native-input.ndjson").open("w") as file:
        for n,(route,stamp,values) in rows_by_id.items():
            if n in guards or route in bad_routes or not values:
                continue
            row=max(values.values(),key=lambda x:len(x["pitch"])).copy()
            if n in additions:
                a=additions[n]
                if reconcile.route(("Kickstarter",n),a["canonical_url"])[1]!=route.strip("/") or parse_stamp(a["launch_utc"]).date()!=stamp.date():
                    guards.add(n)
                    continue
            row["alternate_offer_texts"]=[r["title"]+" "+r["pitch"] for r in values.values() if r["pitch"]!=row["pitch"] or r["title"]!=row["title"]]
            print(json.dumps(row,ensure_ascii=False),file=file)
            counts["exact_dated_texts"]+=1
    unresolved=0
    two_archive_matches=0
    with gzip.open(out/"unproved-native-2026.ndjson.gz","wt") as file:
        for n, detail in sorted(unknown.items()):
            scope_reason="uncorroborated_by_the_second_dated_archive"
            if n in all_prior_ids or n in excluded or ("Kickstarter",n) in reviewed:
                scope_reason="observed_in_earlier_scope_or_exclusions"
            elif len(detail["signatures"])!=1 or any(x[0] in bad_routes for x in detail["signatures"]):
                scope_reason="native_campaign_route_or_date_conflict"
            elif len(detail["sources"])>1:
                scope_reason="two_original_captures_match"
                two_archive_matches+=1
            r=next(iter(detail["sources"].values()))
            print(json.dumps({**r,"scope_reason":scope_reason,"all_sources":list(detail["sources"].values())}),file=file)
            unresolved+=1
    counts["unproved_distinct_native_ids"]=unresolved
    counts["two_archive_matches_outside_prior_keys"]=two_archive_matches
    audit={"saved_expected":expected,"raw_union":before,"cutoff_exclusions_count":before-len(stock),
           "saved_cutoff":cutoff.isoformat(),"frozen_exclusion_ref":str(cutoff_ref.relative_to(repo)),
           "ledger_refs":ledgers,"published_additions":len(additions),"known_dated_native_union":len(known),
           "population_adjustment":0,"additions_refs":add_paths,"counts":dict(counts),
           "conflicting_native":len(guards),"conflicting_routes":len(bad_routes),"source_snapshots":[json.loads(f.with_suffix(".meta.json").read_text()) for f in sources]}
    (out/"original-2026-membership-audit.json").write_text(json.dumps(audit,indent=2)+"\n")
    print(json.dumps(audit),flush=True)

if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:]))
