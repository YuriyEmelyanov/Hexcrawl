"""Recover exact campaign product links from retained original archive snapshots."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit, urlunsplit

from assemble_archive import archive_origin, load_ids, records
from fetch_creator_pages import permitted
import reconcile

def normalized_url(value):
    try:
        split=urlsplit(value)
        query=split.query if split.path.endswith(".php") or split.path=="/store/apps/details" else ""
        return urlunsplit(((split.scheme or "https").lower(),split.netloc.lower(),split.path.rstrip("/"),query,""))
    except ValueError:
        return ""

def run(repo,checkpoint,out,visited,*sources):
    _, reviewed=reconcile.replay(repo,checkpoint)
    years,_=load_ids(repo,2025)
    known=set().union(*years.values())
    seen_links=set()
    for path in visited.glob("**/original-publisher-link-candidates.ndjson"):
        for row in map(json.loads,path.open()):
            link=normalized_url(row["publisher_link"])
            if link:
                seen_links.add((row["native_id"],link))
    old_queue=out.parent/"next36/publisher-link-next-queue.ndjson.gz"
    for row in map(json.loads,gzip.open(old_queue,"rt")):
        seen_links.add((row["native_id"],normalized_url(row["publisher_link"])))
    pool=defaultdict(list)
    identities={}
    conflicts=set()
    all_stats={}
    route_ids={}
    conflicting_routes=set()
    for file in sources:
        capture=file.name.split(".")[0]
        stamp=datetime.fromisoformat(capture+"T23:59:59+00:00")
        metadata=json.loads(file.with_suffix(".meta.json").read_text())
        stats=Counter()
        for line, ordinal,r in records(file):
            stats["raw_rows"]+=1
            identity=archive_origin(r,stamp)
            if identity is None:
                continue
            native,canonical,route,launched=identity
            if native not in known or ("Kickstarter",native) in reviewed or launched.year>2025:
                continue
            repo_id=identities.setdefault(native,(route,launched))
            if repo_id!=(route,launched):
                conflicts.add(native)
            if route_ids.setdefault(route,native)!=native:
                conflicting_routes.add(route)
            profile=r.get("profile") or {}
            link=profile.get("link_url") or ""
            if link and not re.match(r"https?://",link,re.I):
                link="https://"+link
            normalized=normalized_url(link)
            if not (normalized and permitted(link)) or not urlsplit(link).path.strip("/"):
                continue
            if (native,normalized) in seen_links:
                stats["product_link_seen_in_prior_batches"]+=1
                continue
            if len((r.get("blurb") or "").split())<6:
                continue
            stats["indexable_original_links"]+=1
            cat=r.get("category") or {}
            row={"platform":"Kickstarter","native_id":native,"canonical_url":canonical,"launch_utc":launched.isoformat(),
                 "title":r.get("name") or "","pitch":r["blurb"],"state":r["state"],
                 "category":cat.get("slug","") if isinstance(cat,dict) else "",
                 "profile_blurb":profile.get("blurb"),"publisher_link":link,
                 "source_capture":file.name,"source_url":metadata["source_url"],"source_line":line,
                 "source_row_in_line":ordinal}
            pool[native].append(row)
        all_stats[capture]={"counts":stats,"source":metadata}
    output=[]
    holds=Counter()
    for n, rows in pool.items():
        route,stamp=identities[n]
        if n in conflicts or route in conflicting_routes:
            holds["identity_conflict"]+=1
            continue
        if len({normalized_url(r["publisher_link"]) for r in rows})!=1:
            holds["different_creator_links_pending_exact_offer"]+=1
            continue
        row=max(rows,key=lambda r:len(r["pitch"])).copy()
        row["alternate_offer_texts"]=sorted({r["title"]+" "+r["pitch"] for r in rows if r["pitch"]!=row["pitch"] or r["title"]!=row["title"]})
        output.append(row)
    audit={"prior_native_plus_link_pairs":len(seen_links),"eligible_unique_campaigns":len(output),
           "distinct_links":len({r["publisher_link"] for r in output}),"sources":all_stats,"holds":holds}
    (out/"archive-link-index-audit.json").write_text(json.dumps(audit,indent=2)+"\n")
    with (out/"archive-candidate-originals.ndjson").open("w") as original, gzip.open(out/"indexed-archive-creator-links.ndjson.gz","wt") as cursor:
        for row in output:
            print(json.dumps(row,ensure_ascii=False),file=original)
            print(json.dumps({k:row[k] for k in ("native_id","title","launch_utc","canonical_url","publisher_link","source_capture","source_line","source_row_in_line")},ensure_ascii=False),file=cursor)
    print(json.dumps({k:v for k,v in audit.items() if k!="sources"}))

if __name__=="__main__":
    run(*map(Path,sys.argv[1:]))
