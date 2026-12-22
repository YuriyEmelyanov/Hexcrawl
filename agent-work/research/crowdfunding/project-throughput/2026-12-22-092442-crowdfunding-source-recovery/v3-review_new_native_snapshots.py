"""Reconcile external Kickstarter exports with the immutable native decisions ledger."""
import argparse
from collections import Counter
import csv
import gzip
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit

import review_concrete_categories
import review_console_and_publications
import review_csv
import review_digital_distribution
import review_explicit_premises
import review_local_deliverables
import review_named_offers
import review_native_consumer_formats
import review_narrative_formats
import review_realworld_uses

ROOT = Path(__file__).parent
VERSION = "2bf2cb25750127a1420a46062f4235d6009326a8"
IM = f"https://github.com/ImWhiteRabbit/KSInsights/blob/{VERSION}/data"
SOURCES = {
    "may": IM + "/weekly/technology%20%26%20design/upcoming%20%26%20live%20%26%20successful%20projects_May09-2025.csv",
    "aug7": IM + "/daily/20250807/items_live_daily_20250807.csv",
    "aug8": IM + "/daily/20250808/items_live_daily_20250808.csv",
    "ash": "https://github.com/ashmohdd/Crowdfunding-Success-Prediction/blob/24a52653122c3e5154a7ce8d6abaaecc07961ff3/Kickstarter.csv",
}
RULES = (
    review_csv.exclusion, review_console_and_publications.exclusion,
    review_digital_distribution.exclusion, review_explicit_premises.exclusion,
    review_narrative_formats.exclusion, review_realworld_uses.exclusion,
    review_named_offers.exclusion, review_local_deliverables.exclude_local,
    review_concrete_categories.exclusion, review_native_consumer_formats.exclusion,
)


def exclusion(title, pitch, category):
    for rule in RULES:
        status, basis = rule(title, pitch, category)
        if status:
            return status, basis
    return None, "Original pitch does not establish a distinct deliverable"


def load_registry(additional):
    paths = [
        ROOT.parent / "run072443-known-closed-ks.json",
        ROOT / "recent-closed-kickstarter.json",
        ROOT / "open-pass-final-reviewed.json",
        *additional,
    ]
    seen = {key for f in paths for key in json.loads(f.read_text())}
    known_routes = set(json.loads((ROOT.parent / "dedup-source/x4.json").read_text()))
    return seen, known_routes


def parse_entry(raw, line):
    project_id = raw.get("id","")
    stamp = (raw.get("launched_at") or "").removesuffix(" UTC")
    if (raw.get("launched_at") or "").endswith(" UTC"):
        stamp += "+00:00"
    name = raw.get("name","")
    blurb = raw.get("blurb","")
    outcome = raw.get("state","")
    link = raw.get("project_url","")
    if raw.get("category_url"):
        category = urlsplit(raw["category_url"]).path.removeprefix("/discover/categories/").lower()
        from urllib.parse import unquote
        category = unquote(category)
        if category.startswith("film%20") or category.startswith("film & video"):
            category = category.replace("film%20", "film & video", 1)
    else:
        try:
            category = json.loads(raw["category"])["slug"].lower()
        except (ValueError, KeyError, TypeError):
            category = None
    if not link:
        try:
            link = json.loads(raw["urls"])["web"]["project"]
        except (ValueError, KeyError, TypeError):
            link = ""
    if not isinstance(project_id, str) or not project_id.isdecimal() or not name or not stamp or not link:
        return None
    project = urlsplit(link)
    url = urlunsplit((project.scheme,project.netloc,project.path,"",""))
    slug = raw.get("slug") or project.path.split("/")[-1]
    return (int(project_id),name,stamp,blurb,category,slug,url,outcome,line)


def chunk_segments(chunks, low=1, high=1000000):
    for (a,b), path in chunks:
        if b >= low and a <= high:
            yield a,b,path


def parse_segments(chunks, low, high):
    header = next(path for (a,_),path in chunks if a==1).open(encoding="utf-8-sig").readline()
    fields = next(csv.reader([header]))
    snippets = []
    end = 0
    for a,b,path in chunk_segments(chunks,max(1,low-1),high+1):
        content = path.read_text(encoding="utf-8-sig")
        count = len(content.split("\n"))-1
        if not count or count != b-a+1:
            if not (path == chunks[-1][1] and 0 < count < b-a+1):
                raise ValueError(f"{path.name} reports {count} lines, expected {b-a+1}")
        if snippets and a == end+1:
            snippets[-1][1].append(content)
        else:
            snippets.append((a,[content]))
        end = a+count-1
    for start, blocks in snippets:
        records = "".join(blocks).splitlines(keepends=True)
        if start==1:
            records.pop(0)
            start += 1
        reader = csv.reader(records)
        while True:
            line = start + reader.line_num
            row = next(reader,None)
            if row is None:
                break
            if len(row) == len(fields) and low<=line<=high:
                parsed = parse_entry(dict(zip(fields,row)),line)
                if parsed:
                    yield parsed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("--source-config", type=Path)
    parser.add_argument("first", type=int)
    parser.add_argument("last", type=int)
    parser.add_argument("--prior", nargs="*", type=Path, default=[])
    args=parser.parse_args()
    source_urls = {**SOURCES, **(json.loads(args.source_config.read_text()) if args.source_config else {})}
    if args.source not in source_urls:
        parser.error("Unknown source name")
    folder=ROOT.parent/"0924-bulk"
    pattern=re.compile(rf"{args.source}-(\d+)-(\d+)\.csv")
    chunks=sorted((tuple(map(int,pattern.fullmatch(path.name).groups())),path)
                  for path in folder.glob(args.source+"-*.csv") if pattern.fullmatch(path.name))
    by_id, known_routes = load_registry(args.prior)
    reviews=Counter()
    for lo,hi,p in chunk_segments(chunks,args.first,args.last):
        reviews["files"] += 1
    original=list(parse_segments(chunks,args.first,args.last))
    review_csv.exclusion=exclusion
    new,pending,omitted=review_csv.publication_rows(source_urls[args.source],original,by_id,known_routes)
    copies = Counter(i[0] for i in original)
    audit_by_key = {i[0]:i for i in original if copies[i[0]] == 1}
    audit = {str(r["native_id"]):audit_by_key[r["native_id"]][3] for r in new if r["native_id"] in audit_by_key}
    output=dict(complete_range=[args.first,args.last], data_files=reviews["files"],
                original_rows=len(original),unique_source_ids=len(copies),historically_known_ids=len(by_id),
                reviewed=new, pending=pending, omitted=omitted, original_pitches=audit,
                source=source_urls[args.source],
                by_status=dict(Counter(r["status"] for r in new)),
                by_launch_year=dict(Counter(r["launch_year"] for r in new)))
    path=folder/f"result-{args.source}-{args.first}-{args.last}.json"
    path.write_text(json.dumps(output,ensure_ascii=False))
    print({**output,"reviewed":len(new),"pending":len(pending),"original_pitches":len(audit)})


if __name__=="__main__":
    main()
