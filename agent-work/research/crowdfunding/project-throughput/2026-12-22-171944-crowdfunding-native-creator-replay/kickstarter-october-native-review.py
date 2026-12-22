"""Index and adjudicate the dated public October Web Robots Kickstarter export."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import sqlite3
from urllib.parse import urlsplit, urlunsplit
import zipfile

from bitmorse_native_review import classify
from creator_local_language import make_row
from review_genre_specific_deliverables import clean
from review_join import normalize
from review_new_native_snapshots import load_registry

SOURCE = "https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_2026-10-12T07_08_07_724Z.zip"
OUTCOMES = {"successful","failed","canceled","cancelled","suspended","live"}
END = datetime(2026,12,4,tzinfo=timezone.utc)


def main():
    c=argparse.ArgumentParser(description=__doc__)
    c.add_argument("archive",type=Path)
    c.add_argument("work",type=Path)
    a=c.parse_args()
    w=a.work
    with a.archive.open("rb") as f:
        digest=hashlib.file_digest(f,"sha256").hexdigest()
    prior, known_routes = load_registry([w/q for q in (
        "verified-1323-baseline-ids.json","../1123/final-run-ids-2847.json",
        "../1123/new-ks-known.json","../0819-planeta/0924-csv-exclude-ids.json",
        "../0924-bulk/active-run-closed.json")])
    prior.update(r["native_id"] for r in json.loads((w/"queue-1518-finaldraft.json").read_text()) if r.get("platform")=="Kickstarter")
    prior.update(json.loads((w/"accepted-before-171944-october.json").read_text()))
    csv.field_size_limit(3<<20)
    members={}
    routed=defaultdict(set)
    signature=defaultdict(set)
    by_id=defaultdict(list)
    source_counts=Counter()
    all_ids=set()
    with zipfile.ZipFile(a.archive) as z:
        for info in z.infolist():
            if not info.filename.endswith(".csv") or not info.filename.startswith("Kickstarter"):
                continue
            members[info.filename]={"plain_bytes":info.file_size,"archive_crc32":format(info.CRC,"08x")}
            with z.open(info) as r:
                csvr=csv.DictReader(io.TextIOWrapper(r,encoding="utf-8-sig",newline=""))
                while True:
                    line=csvr.line_num+1
                    row=next(csvr,None)
                    if row is None:
                        break
                    source_counts["physical_records"]+=1
                    try:
                        nid=int(row["id"])
                        date=datetime.fromtimestamp(int(row["launched_at"]),timezone.utc)
                        title=clean(row["name"])
                        pitch=clean(row.get("blurb") or "")
                        cat=json.loads(row["category"])["slug"].lower()
                        outcome=row["state"].strip().lower()
                        parsed=urlsplit(json.loads(row["urls"])["web"]["project"])
                        route=urlunsplit(("https",parsed.netloc.lower(),parsed.path.rstrip("/"),"",""))
                        slug=(row.get("slug") or "").lower()
                    except (KeyError,ValueError,TypeError,OverflowError,OSError,AttributeError):
                        source_counts["row_metadata_invalid"]+=1
                        continue
                    if nid<=0 or not title or not (2010<=date.year<=2026) or date>=END or outcome not in OUTCOMES:
                        source_counts["no_eligible_original_launch"]+=1
                        continue
                    if parsed.netloc.lower() not in ("www.kickstarter.com","kickstarter.com") or not parsed.path.startswith("/projects/") or len(parsed.path.strip("/").split("/"))!=3 or not slug or not route.lower().endswith("/"+slug):
                        source_counts["route_mismatch"]+=1
                        continue
                    ts=date.isoformat().replace("+00:00","Z")
                    all_ids.add(nid)
                    uri=parsed.path.rstrip("/")
                    routed[uri].add(nid)
                    words=(normalize(title),normalize(pitch))
                    if all(words):
                        signature[words].add(nid)
                    if nid in prior:
                        source_counts["prior_resolved_physical_rows"]+=1
                        continue
                    by_id[nid].append((nid,title,ts,cat,outcome,route,pitch,SOURCE,line,info.filename,None,"october"))
    old=sqlite3.connect(w/"1621-creator-cache.sqlite")
    old.execute("CREATE TEMP TABLE candidates(k INTEGER PRIMARY KEY)")
    old.executemany("INSERT INTO candidates VALUES (?)",[(key,) for key in by_id])
    existing=defaultdict(list)
    for k,t,dt,route,pitch in old.execute("SELECT a.k,a.title,a.dt,a.route,a.pitch FROM archives a JOIN candidates b ON a.k=b.k"):
        existing[k].append((t,dt,route,pitch))
    out=[]
    pending=[]
    audit={}
    confirmed_times={}
    for nid, rows in by_id.items():
        first=rows[0]
        _,title,ts,cat,outcome,route,pitch,*_=first
        old_rows=existing[nid]
        if len({(normalize(x[1]),x[2],x[5]) for x in rows})!=1 or any((normalize(t)!=normalize(title) or dt!=ts or u and u!=route) for t,dt,u,_ in old_rows):
            reason="conflicting_native_title_timestamp_or_route"
        elif not route or len(routed[urlsplit(route).path])!=1 or urlsplit(route).path in known_routes or len(signature[(normalize(title),normalize(pitch))])>1:
            reason="possible_alias_or_relaunch"
        elif all(normalize(pitch)==normalize(p) for _,_,_,p in old_rows) and old_rows:
            reason="already_saw_same_creator_text"
        else:
            confirmed_times[nid]=ts
            versions=[classify(row) for row in rows]
            judged={(status,basis,rule) for status,basis,rule in versions if status}
            if len(judged)!=1:
                reason=versions[0][1] if not judged else "creator_versions_disagree"
            elif any(x[0] is None for x in versions):
                reason="one_archive_version_still_unclear"
            else:
                status,basis,rule=next(iter(judged))
                data=make_row(first,status,basis)
                data["source_locator"]={"archive_member":first[9],"physical_csv_line":first[8],"fields":["id","name","launched_at","blurb","category","state","urls.web.project"]}
                data["decision_rule_family"]=rule
                out.append(data)
                audit[nid]=[title,pitch,rule]
                source_counts[status]+=1
                continue
        pending.append([nid,int(ts[:4]),first[9],first[8],reason])
        source_counts[reason]+=1
    out.sort(key=lambda r:(r["launch_year"],r["native_id"]))
    stats={"rows":out,"pending":pending,"pending_fields":["native_id","utc_year","archive_member","physical_csv_line","reason"],"audit":audit,
           "source":SOURCE,"sha256":digest,"members":members,"counts":source_counts,
           "distinct_scope_ids":len(all_ids),"distinct_scope_not_previously_decided":len(by_id),
           "distinct_not_previously_decided_overlapping_known_unresolved":sum(bool(v) for v in existing.values()),
           "distinct_new_or_changed_original_text_and_consistent_identity":len(confirmed_times)}
    (w/"171944-kickstarter-october-replay.json").write_text(json.dumps(stats,ensure_ascii=False))
    print(len(out),len(pending),digest,len(all_ids),len(by_id),len(confirmed_times),len(members))
    print(dict(source_counts))


if __name__=="__main__":
    main()
