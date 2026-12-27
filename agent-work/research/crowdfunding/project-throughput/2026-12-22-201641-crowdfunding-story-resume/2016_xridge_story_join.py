"""Join independent original Kickstarter stories to verified launch identities."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sqlite3
import unicodedata
from urllib.parse import urlparse

ROOT = Path(__file__).parent
SOURCE = "https://github.com/Billliu1993/Crowdfunding-Project-Idea-Validator/blob/b50f74bee2840f3f389f7ae0057032f2a8f25aff235ecdata/model_data.csv"
SOURCE_BLOB = "e35e9a15d2168750eb0aa7b0b89106a79a9eb84b"
RELEVANT = re.compile(r"\b(?:hex[- ]?crawls?\w*|hex[- ]maps?|keyed hex(?:es)?|hexagonal (?:tiles?|grid|maps?)|"
                      r"hex[- ]based (?:overland|wilderness|exploration)|regional hex|hex grid|wilderness hex|"
                      r"dungeon master|role[- ]?playing game|tabletop (?:rpg|game)|ttrpg|jeux? de r[ôo]le)\b",re.I)


def fold(text):
    return " ".join(re.sub(r"[^\w]+"," ",unicodedata.normalize("NFKC",text).casefold()).split())


def pathname(url):
    path = urlparse(url).path.rstrip("/")
    return path if path.startswith("/projects/") else ""


def index_snapshot(file_path, ids, index):
    with file_path.open("r",encoding="utf-8-sig",newline="") as file:
        reader = csv.DictReader(file)
        if not {"id","launched_at","name"} <= set(reader.fieldnames or []):
            return 0
        count = 0
        for line, row in enumerate(reader, 2):
            native_id = row.get("id","")
            if not native_id.isdigit() or int(native_id) not in ids:
                continue
            try:
                dt=datetime.fromtimestamp(int(row["launched_at"]),timezone.utc).isoformat().replace("+00:00","Z")
            except (TypeError,ValueError,OverflowError,OSError):
                continue
            count += 1
            url = ""
            try:
                url = json.loads(row.get("urls","")).get("web",{}).get("project","")
            except (TypeError,ValueError,AttributeError):
                pass
            locator={"source_url":row.get("source_url",""),"member":file_path.name,"csv_record_ordinal":line,"physical_last_line":reader.line_num}
            index[int(native_id)].append((dt,row["name"],url,locator))
        return count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("source","known_ids","legacy_aliases","output"):
        parser.add_argument(name, type=Path)
    parser.add_argument("--archive-cache", type=Path, action="append", required=True)
    parser.add_argument("--native-csv",type=Path,action="append",default=[])
    args=parser.parse_args()
    csv.field_size_limit(2*1024*1024)
    closed=set(json.loads(args.known_ids.read_text()))
    legacy=json.loads(args.legacy_aliases.read_text())
    legacy_names={(r["year"],fold(r["title"])) for r in legacy.values() if r.get("title")}
    counts=Counter()
    source_rows={}
    name_conflicts=set()
    with args.source.open(encoding="utf-8-sig",newline="") as f:
        reader=csv.DictReader(f)
        for index,r in enumerate(reader,1):
            counts["published_rows"]+=1
            if len((r.get("story") or "").strip())<100:
                counts["insufficient_source_story"]+=1
                continue
            native_id=int(r["id"])
            if native_id in closed:
                counts["already_decided"]+=1
                continue
            if native_id in source_rows:
                old=source_rows[native_id][0]
                if (fold(old["name"]), old["month"])!=(fold(r["name"]),r["month"]):
                    name_conflicts.add(native_id)
                counts["duplicate_source_row"]+=1
                continue
            source_rows[native_id]=(r,index,reader.line_num)
    index=defaultdict(list)
    for cache in args.archive_cache:
        with sqlite3.connect(cache) as db:
            for nid,title,dt,category,outcome,route,pitch,source,line,member,identity,group in db.execute("select * from archives"):
                if nid in source_rows and dt and title:
                    index[nid].append((dt,title,route,{"source_url":source,"member":member,"physical_line":line,"source_group":group,"identity_source":identity}))
    stats={}
    for file_path in args.native_csv:
        try:
            stats[file_path.name]=index_snapshot(file_path,source_rows,index)
        except (csv.Error,UnicodeError) as error:
            stats[file_path.name]={"error":str(error)}
    result=[]
    pending=[]
    for native_id,(r,ordinal,line) in source_rows.items():
        name,pitch,story = r["name"],r["blurb"],r["story"]
        pathname_hint=pathname(r["URL"]).rsplit("/",1)[-1]
        dates={d for d,_,_,_ in index.get(native_id,[]) if d and "2018-01-01"<=d<"2020-01-01"}
        basic={"platform":"Kickstarter","native_id":native_id,"title":name,
               "source_locator":{"blob_sha":SOURCE_BLOB,"csv_record_ordinal":ordinal,"physical_last_line":line}}
        candidates=[(dt,route,loc) for dt,actual_title,route,loc in index.get(native_id,[]) if
                    dt in dates and int(dt[5:7])==int(r["month"]) and
                    (fold(name)==fold(actual_title) or pathname_hint and pathname_hint==pathname(route or "").rsplit("/",1)[-1])]
        if native_id in name_conflicts or len(dates)!=1 or not candidates:
            pending.append({**basic,"reason":"no_unambiguous_native_utc_identity","source_month":r["month"]})
            continue
        dt,route,loc=next((x for x in candidates if x[1]),candidates[0])
        year=int(dt[:4])
        if (year,fold(name)) in legacy_names or pathname(route or "") in legacy:
            pending.append({**basic,"reason":"legacy_route_or_title_alias","launch_year":year})
            continue
        route_set=sorted({pathname(x[1]) for x in candidates if x[1] and pathname(x[1])})
        if len({rt.rsplit("/",1)[-1] for rt in route_set})>1:
            pending.append({**basic,"reason":"distinct_project_slugs_for_same_native_id","launch_year":year})
            continue
        match=RELEVANT.search(name+" "+pitch+" "+story)
        result.append({**basic,"launch_utc":dt,"launch_year":year,"source_url":SOURCE,
                       "canonical_url":"https://www.kickstarter.com"+pathname(route) if route else None,
                       "source_category":r["category_slug"],"outcome_as_reported":r["binary_state"],
                       "published_description":pitch,"story":story,"date_evidence":loc,
                       "identity_aliases":route_set,"thematic_hold":bool(match)})
    result.sort(key=lambda r:(r["launch_year"],r["native_id"]))
    counts["matched_source_rows"]=len(result)
    counts["thematic_hold"]=sum(r["thematic_hold"] for r in result)
    counts["identity_pending"]=len(pending)
    args.output.write_text(json.dumps({"counts":counts,"rows":result,"pending_identity":pending,"source_reads":stats},ensure_ascii=False))
    print(counts)


if __name__=="__main__":
    main()
