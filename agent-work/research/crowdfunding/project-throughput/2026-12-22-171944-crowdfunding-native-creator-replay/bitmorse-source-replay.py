"""Re-review saved unresolved native IDs against the pinned Bitmorse snapshot."""
import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import sqlite3

SOURCE = "https://huggingface.co/datasets/bitmorse/kickstarter_2022-2021/blob/e2f24073261225182047457245f810e5c8938047/kickstarter_2022-2021_unique_blurbs.csv"


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("index_directory",type=Path)
    parser.add_argument("known_decisions",type=Path)
    parser.add_argument("output_cache",type=Path)
    args=parser.parse_args()
    known=set(json.loads(args.known_decisions.read_text()))
    eligible={}
    pending_reasons=Counter()
    for path in args.index_directory.glob("bitmorse-native-*-pending-*.json.gz"):
        with gzip.open(path,"rt",encoding="utf-8") as f:
            package=json.load(f)
        for key,line,year,reason in package["rows"]:
            pending_reasons[reason]+=1
            if reason not in ("independent_funded_product_unresolved","short_or_empty_original_pitch","protected_possible_tabletop_regional_application"):
                continue
            if key not in known:
                eligible[line]=(key,int(year),reason)
    csv.field_size_limit(3<<20)
    conn=sqlite3.connect(args.output_cache)
    conn.execute("DROP TABLE IF EXISTS archives")
    conn.execute("CREATE TABLE archives(k INT,title TEXT,dt TEXT,category TEXT,outcome TEXT,route TEXT,pitch TEXT,source TEXT,line INT,archive_member TEXT,identity_source TEXT,group_name TEXT)")
    stats=Counter()
    with args.archive.open(encoding="utf-8-sig",newline="") as stream:
        reader=csv.DictReader(stream)
        while True:
            line=reader.line_num+1
            r=next(reader,None)
            if r is None:
                break
            if line not in eligible:
                continue
            expected, year, origin=eligible[line]
            try:
                native=int(r["id"])
                dt=datetime.fromtimestamp(int(r["launched_at"]),timezone.utc)
                route=json.loads(r["urls"])["web"]["project"].split("?")[0].rstrip("/")
                if expected!=native or dt.year!=year:
                    raise ValueError(f"Native row no longer matches index at line {line}")
            except (TypeError,KeyError,ValueError,OverflowError,OSError) as exc:
                stats["unverified_row"]+=1
                continue
            if not (2010<=dt.year<=2026) or dt>=datetime(2026,12,4,tzinfo=timezone.utc):
                stats["outside_scope"]+=1
                continue
            if origin=="protected_possible_tabletop_regional_application":
                # Keep the protected project queued for a distinct, positive source or rule check.
                stats["rpg_sensitive_prior_guard"]+=1
                continue
            conn.execute("INSERT INTO archives VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",(native,r.get("name") or "",dt.isoformat().replace("+00:00","Z"),r.get("category") or "",r.get("state"),route,r.get("blurb") or "",SOURCE+f"#L{line}",line,"kickstarter_2022-2021_unique_blurbs.csv",None,"bitmorse"))
            stats["matched_original_source"]+=1
    conn.commit()
    print(json.dumps({"eligible_for_validation":len(eligible),"cache":str(args.output_cache),"pending_archive_reasons":pending_reasons,"stats":stats}))


if __name__=="__main__":
    main()
