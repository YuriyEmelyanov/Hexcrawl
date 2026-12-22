"""Resolve saved open Kickstarter native rows with reproducible positive evidence."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
from review_csv import publication_rows
import review_csv
from review_creator_specific_public_deliverables import review as deliverables
from review_creator_literal_subject import review as subjects
from review_direct_software_execution import rule as digital
from review_direct_authored_publication import rule as publication
from review_direct_materials_and_production import rule as materials
from review_direct_physical_application import rule as equipment
import review_new_native_snapshots as snapshots

ROOT = Path(__file__).parent
SNAPSHOT = ROOT.parent / "0924-bulk"
ASSUME_TEXT_CONTEXTS=("music/", "publishing/", "food/", "theater/", "technology/",
                      "games/video games", "art/", "technology/gadgets", "fashion/")


def classify(title,pitch,category):
    classifiers=(deliverables,subjects,digital,publication,materials,equipment)
    if category:
        for detector in classifiers:
            status,basis=detector(title,pitch,category)
            if status:
                return status,basis
    else:
        matches={detector(title,pitch,prefix) for detector in classifiers
                 for prefix in ASSUME_TEXT_CONTEXTS}
        matches.discard((None,None))
        if len(matches)==1:
            status,basis=matches.pop()
            return status+"_positive_text_only",basis
    return None,"Original evidence insufficient or potential mixed scope"


def from_original_csv_reviews():
    for ix, name in enumerate(("parinsights","riley")):
        path=ROOT/f"{name}-pending.json.gz"
        manifest=json.load(gzip.open(path,"rt"))
        pending={r[0]:r for r in manifest["rows"]}
        lookup={(r[0],int(r[3].rsplit("#L",1)[1])):r for r in pending.values()}
        raw={}
        for segment in ROOT.glob(f"ks-csv-{ix}-*.json"):
            for r in json.loads(segment.read_text()):
                if key:=(r[0],r[-1]):
                    p=lookup.get(key)
                    if p and p[2]==r[6]:
                        raw[key]=r
        src=next(iter(pending.values()))[3].rsplit("#L",1)[0]
        yield name,src,len(pending),raw.values()


def from_native_snapshot_reviews():
    manifests={}
    for path in SNAPSHOT.glob("result-*.json"):
        got=json.loads(path.read_text())
        if not isinstance(got,list) and isinstance(got.get("pending"),list) and got.get("source"):
            slug=path.name.split("-")[1]
            current=manifests.setdefault(slug,(got["source"],{}))
            for row in got["pending"]:
                ref=row["source_url"]
                if ref.startswith(current[0]+"#L"):
                    current[1][row["native_id"],int(ref.rsplit("#L",1)[1])]=row
    for slug,(source,targets) in manifests.items():
        local=[]
        chunks=[]
        for f in SNAPSHOT.glob(f"{slug}-*.csv"):
            if m:=re.fullmatch(r"[a-z0-9]+-(\d+)-(\d+)\.csv",f.name):
                a,b=map(int,m.groups())
                chunks.append((a,b,f))
        if not chunks or not any(a==1 for a,b,f in chunks):
            continue
        chunks.sort()
        for row in snapshots.parse_segments([((a,b),f) for a,b,f in chunks], 1, max(b for a,b,f in chunks)):
            old=targets.get((row[0],row[-1]))
            if old and row[6]==old["canonical_url"]:
                local.append(row)
        yield slug, source,len(targets),local


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--prior",type=Path,nargs="+",required=True)
    parser.add_argument("--family",choices=("older-csv","ks-insights"),required=True)
    a=parser.parse_args()
    prior,known_routes=snapshots.load_registry(a.prior)
    source_sets=from_original_csv_reviews if a.family=="older-csv" else from_native_snapshot_reviews
    review_csv.exclusion=classify
    all_rows=[]
    manifest={}
    for name,src,source_count,raw in source_sets():
        raw=list(raw)
        decisions,pending,omitted=publication_rows(src,raw,prior,known_routes)
        pitches={r[0]:r[3] for r in raw}
        for decision in decisions:
            decision["archived_author_pitch"]=pitches[decision["native_id"]]
        prior.update(x["native_id"] for x in decisions)
        all_rows.extend(decisions)
        manifest[name]={"source":src,"queued_source_rows":source_count,
                        "original_creator_rows_recovered":len(raw),
                        "decisions":len(decisions),"pending":len(pending),"omitted":omitted}
    a.output.write_text(json.dumps({"input_sources":manifest,"rows":all_rows},ensure_ascii=False))
    print(sum(z["original_creator_rows_recovered"] for z in manifest.values()),len(all_rows),
          Counter(z["status"] for z in all_rows),flush=True)


if __name__=="__main__":
    main()
