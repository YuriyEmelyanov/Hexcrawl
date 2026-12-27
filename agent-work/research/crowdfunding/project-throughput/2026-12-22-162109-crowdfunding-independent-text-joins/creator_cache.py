"""Materialize new unreviewed archive records with immutable row locators for repeated scans."""
from collections import Counter
import csv
from datetime import datetime, timezone
import gzip
import json
from pathlib import Path
import sqlite3
import sys

root=Path(__file__).parent
sys.path.insert(0,str(root.parent/"0819-planeta"))
from open_archive_evidence import open_archive
from review_new_native_snapshots import load_registry
from review_feb2026_native_snapshot import original_rows

HISTORY_ID_REF="https://github.com/ayoubabozer/kickstarter/blob/d3008dbeab1ab9e62b84d8e7089bb51b0b14d202/ks-projects-201801.csv"
HISTORY_PITCH_REFS={
    "train":"https://github.com/gdesmaziers/KickStarterPrediction/blob/526bbf93f40aaf0f85a557c1ed9ce124934219c9/data/kickstarter.csv",
    "test":"https://github.com/sarchak/MachineLearningNotebooks/blob/c93a837fd04a1ae25d2b4462367fcf7f0bacd065/dataset/kickstarter/test.csv",
}
DEC_ARCHIVE="https://s3.amazonaws.com/weruns/forfun/Kickstarter/Kickstarter_2026-12-14T09_30_40_630Z.zip"

def build():
    csv.field_size_limit(3<<20)
    base,_=load_registry([root/x for x in ("verified-1323-baseline-ids.json","../1123/final-run-ids-2847.json","../1123/new-ks-known.json","../0819-planeta/0924-csv-exclude-ids.json","../0924-bulk/active-run-closed.json")])
    for name in ("queue-1518-finaldraft.json","1621-reviewed-production.json"):
        base.update(x["native_id"] for x in json.load(open(root/name)) if x["platform"]=="Kickstarter")
    open_ids=set()
    for f in (root/"feb-complete-queue").glob("pending-*.json.gz"):
        open_ids.update(x[0] for x in json.load(gzip.open(f,"rt")) if x[-1] in ("unresolved_requires_clearer_product_evidence","tabletop_or_other_candidate_requires_primary_confirmation","possible_rpg_hex_or_ambiguous_format"))
    for f in ("after_february_snapshot","historical_overlap"):
        open_ids.update(x[0] for x in json.load(open(root/"dec2026-snapshot"/(f+".json")))["pending"])
    open_ids -= base
    db=sqlite3.connect(root/"1621-creator-cache.sqlite")
    db.execute("DROP TABLE IF EXISTS archives")
    db.execute("CREATE TABLE archives(k INT, title TEXT, dt TEXT, category TEXT, outcome TEXT, route TEXT, pitch TEXT, source TEXT, line INT, archive_member TEXT, identity_source TEXT, group_name TEXT)")
    statement="INSERT INTO archives VALUES(?,?,?,?,?,?,?,?,?,?,?,?)"
    for cohort,r in open_archive():
        k,title,ts,pitch,cat,slug,outcome,early,native,*_=r
        if k not in base:
            dt=datetime.fromtimestamp(ts,timezone.utc)
            db.execute(statement,(k,title,dt.isoformat().replace("+00:00","Z"),cat,outcome,None,pitch,HISTORY_PITCH_REFS[cohort]+f"#L{early}",early,None,HISTORY_ID_REF+f"#L{native}",cohort))
    raw_meta=json.load(open(root/"feb-complete-queue/summary.json"))["verified_shards"]
    for group,inputs in (("february",[root/n for n in raw_meta]),("december",sorted((root/"dec2026-snapshot").glob("Kickstarter*.csv")))):
        for k,title,dt,cat,outcome,url,pitch,src,line in original_rows({},inputs,Counter()):
            if k in open_ids:
                db.execute(statement,(k,title,dt.isoformat().replace("+00:00","Z"),cat,outcome,url,pitch,DEC_ARCHIVE if group=="december" else f"{src}#L{line}",line,src.rsplit("/",1)[-1],None,group))
    db.execute("CREATE INDEX archive_key ON archives(k)")
    db.commit()
    print(db.execute("SELECT group_name,COUNT(*),COUNT(DISTINCT k) FROM archives GROUP BY group_name").fetchall())
    print(db.execute("SELECT COUNT(DISTINCT k) FROM archives").fetchone())

if __name__=="__main__":
    build()
