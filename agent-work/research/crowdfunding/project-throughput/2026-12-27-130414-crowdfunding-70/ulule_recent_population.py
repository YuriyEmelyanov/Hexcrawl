"""Find newly documented Ulule launches in the current official ended catalog."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlencode, urlsplit

import reconcile

repo, pilot, out = map(Path, sys.argv[1:4])
directory = sys.argv[4]
prior_root = repo / "agent-work/research/crowdfunding"
checkpoint = Path(sys.argv[5])
_, reviewed = reconcile.replay(repo,checkpoint)
old_ids = {native for platform,native in reviewed if platform == "Ulule"}
old_routes = set()
old_titles = set()
old_pitches = set()

def norm(s):
    return " ".join(re.findall(r"[^\W_]+",unicodedata.normalize("NFKC",s or "").casefold()))

def text_for(row):
    lang=row.get("lang") or "fr"
    title=row.get("name_"+lang) or row.get("title") or row.get("name_fr") or row.get("name_en") or ""
    pitch=row.get("subtitle_"+lang) or row.get("subtitle") or row.get("subtitle_fr") or row.get("subtitle_en") or ""
    return title,pitch

def signed_rows(paths):
    for path in sorted(paths):
        file_open=gzip.open if path.suffix==".gz" else open
        with file_open(path,"rt") as file:
            group=json.load(file)
        for page in group if isinstance(group,list) else [group]:
            for row in page.get("projects",[]):
                yield page,row

sources = sorted(prior_root.rglob("*ulule*offsets*.json.gz"))
for _, row in signed_rows(sources):
    if isinstance(row.get("id"),int):
        old_ids.add(row["id"])
    if row.get("slug"):
        old_routes.add(row["slug"].casefold())
    title,pitch=map(norm,text_for(row))
    if title:
        old_titles.add(title)
    if len(pitch.split())>=6:
        old_pitches.add(pitch)
history = prior_root / "project-throughput/2026-12-23-012114-crowdfunding-author-offers/historical-native-key-guard-manifest.json"
for part in reconcile.read(history)["parts"]:
    old_ids.update(int(n) for n in reconcile.read(repo/part["ref"]).get("Ulule",[]) if str(n).isdigit())

attempts=Counter()
appearances = defaultdict(set)
routes=defaultdict(set)
titles=defaultdict(set)
rows=[]
page_refs={}
for page,row in signed_rows(list(pilot.glob("new-*.json"))+list(pilot.glob("ulule-population-source-*.json.gz"))):
    meta=page["meta"]
    offset=meta["offset"]
    native, slug, launched = row.get("id"),row.get("slug"),row.get("date_start")
    url=row.get("absolute_url") or ""
    title,pitch=text_for(row)
    page_refs[offset]=dict(offset=offset,rows=len(page["projects"]),total_count=meta["total_count"],
                           source_url="https://api.ulule.com/v1/search/projects?"+urlencode({"q":"status:ended sort:date_start_desc","limit":meta["limit"],"offset":offset}))
    attempts["observed_rows"]+=1
    if not (isinstance(native,int) and slug and launched and row.get("finished") is True
            and urlsplit(url).hostname in ("ulule.com","www.ulule.com") and urlsplit(url).path.strip("/")==slug):
        attempts["row_without_confirmed_native_launch"]+=1
        continue
    launched=datetime.fromisoformat(launched)
    if launched.utcoffset() is None or not "2010-01-01"<=launched.date().isoformat()<"2026-12-04":
        attempts["outside_agreed_launch_window"]+=1
        continue
    slug=slug.casefold()
    appearances[native].add((slug,launched.isoformat()))
    routes[slug].add(native)
    if title:
        titles[norm(title)].add(native)
    if native in old_ids:
        attempts["previous_native_id"]+=1
        continue
    if slug in old_routes or (norm(title) and norm(title) in old_titles) or norm(pitch) in old_pitches:
        attempts["possible_historical_alias_held"]+=1
        continue
    rows.append(dict(platform="Ulule",native_id=native,launch_utc=launched.isoformat(),
                     canonical_url=url, title=title, pitch=pitch, archived_finish=True,source_offset=offset,
                     archived_outcome=row.get("status"),source_url=page_refs[offset]["source_url"]))
native_additions={}
for row in rows:
    native=row["native_id"]
    slug,day=next(iter(appearances[native]))
    if len(appearances[native])>1 or len(routes[slug])>1 or len(titles[norm(row["title"])])>1:
        attempts["ambiguous_new_routes_dates_or_titles_held"]+=1
        continue
    native_additions.setdefault(native,row)
attempts["confirmed_additions"]=len(native_additions)
population = {
    "scope":"Distinct verified native Ulule launches before the 4 December 2026 exclusive cutoff, newly represented in the platform's ended-campaign catalog.",
    "adjustment":len(native_additions),"adds_reviewed_verdicts":0,
    "platforms":{"Ulule":{
        "previous_minimum":58411,"new_minimum":58411+len(native_additions),
        "prior_population_ref":"agent-work/research/crowdfunding/project-throughput/2026-12-22-191704-crowdfunding-archive-replay/population-minimum-and-ulule-archive-union.json",
        "added_native_ledger_ref":directory+"/ulule-new-population-native.json",
        "source":"https://api.ulule.com/v1/search/projects",
    }},
    "comparison":"Union the named recent archive IDs with all older Ulule archive snapshots. Rows sharing previous or concurrent route, substantive pitch, title, incompatible launch date, or reviewed native IDs are conservatively withheld. The raw page total is a catalog control count only.",
    "attempts":dict(attempts),"prior_source_count":len(sources),
    "queried_pages":list(page_refs.values()),
}
(out/"population-update.json").write_text(json.dumps(population,ensure_ascii=False,indent=2)+"\n")
(out/"ulule-new-population-native.json").write_text(json.dumps(list(native_additions.values()),ensure_ascii=False,indent=2)+"\n")
