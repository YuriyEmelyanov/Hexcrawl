"""Index linked work published on original creator crowdfunding cards."""
from collections import Counter
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit
from datetime import datetime, timezone

from assemble_archive import archive_origin, load_ids, records
import reconcile

def output_format(value):
    valid=urlsplit(value)
    path=valid.path
    site=(valid.hostname or "").casefold()
    if site=="store.steampowered.com" and re.match(r"/app/\d+",path):
        return "steam_work"
    if site in {"itunes.apple.com","apps.apple.com"} and re.search(r"/app/[^/]+/id\d+",path):
        return "apple_app"
    if site=="play.google.com" and path=="/store/apps/details" and re.search(r"(?:[&?]|^)id=[a-z0-9._]+",valid.query,re.I):
        return "android_app"
    if site.endswith(".bandcamp.com") and re.match(r"/(?:album|track)/[^/]+",path):
        return "bandcamp_release"
    if site in {"www.imdb.com","imdb.com"} and re.match(r"/title/tt\d+",path):
        return "film_release"
    if site.endswith(".itch.io") and len(path.strip("/").split("/"))==1 and path.strip("/"):
        return "indie_game_or_media_work"
    if site in {"www.drivethrurpg.com","www.drivethrufiction.com","www.dmsguild.com","www.wargamevault.com"} and re.search(r"/product/\d+",path):
        return "publisher_catalog_work"
    return None

def index_archive(archive,out,url,cutoff,history,known):
    result={}
    counts=Counter()
    for index,subindex,r in records(archive):
        original=archive_origin(r,cutoff)
        if not original:
            continue
        n,canonical,route,stamp=original
        if n not in known:
            counts["known_native_membership_unproved"]+=1
            continue
        if ("Kickstarter",n) in history:
            counts["reviewed_native_rows"]+=1
            continue
        profile=r.get("profile") or {}
        link=profile.get("link_url") or ""
        if not link:
            continue
        try:
            where=output_format(link if link.startswith(("https://","http://")) else "https://"+link)
        except ValueError:
            counts["malformed_creator_link"]+=1
            continue
        if not where:
            continue
        if n in result and result[n]["publisher_link"]!=link:
            counts["multiple_links"]+=1
            result[n]["additional_links"].append(link)
            continue
        counts[where]+=1
        result.setdefault(n,dict(platform="Kickstarter",native_id=n,canonical_url=canonical,
          launch_utc=stamp.isoformat(), title=r.get("name"),pitch=r.get("blurb"),
          profile_blurb=profile.get("blurb"),publisher_link=link,publisher_link_text=profile.get("link_text"),
          linked_class=where,source_capture=archive.name,source_url=url,source_line=index,
          source_row_in_line=subindex,additional_links=[]))
    with (out/"original-publisher-link-candidates.ndjson").open("w") as f:
        for row in result.values():
            print(json.dumps(row,ensure_ascii=False),file=f)
    (out/"original-publisher-link-audit.json").write_text(json.dumps({
        "candidate_counts":dict(Counter(r["linked_class"] for r in result.values())),
        "rows":len(result),"source_counts":dict(counts)},indent=2)+"\n")


def main():
    root,baseline,out,archive_folder=map(Path,sys.argv[1:5])
    _,history=reconcile.replay(root,baseline)
    years,_=load_ids(root,2025)
    known=set().union(*years.values())
    original=len(known)
    import gzip
    dirs=root/"agent-work/research/crowdfunding/project-throughput"
    additions=[]
    # The current late-2026 TSV exceeds the old aggregate by 489 IDs.
    # Use the dated April original-ID release and explicitly credited supplements.
    early_2026=dirs/"kickstarter-april-2026/ks-apr2026-2026.tsv.gz"
    with gzip.open(early_2026,"rt") as source:
        native_2026={int(row.split("\t",1)[0]) for row in source
                     if row.split("\t",1)[0].isdigit()}
    known.update(native_2026)
    additions.append({"ref":str(early_2026.relative_to(root)),"native_rows":len(native_2026)})
    for f in sorted(dirs.glob("*/kickstarter-native-population-*.json.gz")):
        with gzip.open(f,"rt") as source:
            data=json.load(source)
        rows=data if isinstance(data,list) else data.get("rows") or data.get("records") or data.get("native_records") or []
        considered=0
        for row in rows:
            native=row["native_id"] if isinstance(row,dict) else row[0]
            if str(native).isdigit():
                known.add(int(native))
                considered+=1
        additions.append({"ref":str(f.relative_to(root)),"native_rows":considered})
    (out/"native-membership-audit.json").write_text(json.dumps({
        "original_exact_native_ids":original,"with_saved_native_population_updates":len(known),
        "sources":additions},indent=2)+"\n")
    for date in sys.argv[5:]:
        archive=archive_folder/(date+".json.gz")
        meta=json.loads((archive_folder/(date+".json.meta.json")).read_text())
        folder=out/"inputs"/date
        folder.mkdir(parents=True,exist_ok=True)
        cutoff=datetime.fromisoformat(date).replace(tzinfo=timezone.utc)
        index_archive(archive,folder,meta["source_url"],cutoff,history,known)
        print(date,(folder/"original-publisher-link-audit.json").read_text(),flush=True)

if __name__=="__main__":
    main()
