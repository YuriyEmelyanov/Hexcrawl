"""Index linked work published on original creator crowdfunding cards."""
from collections import Counter
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit
from datetime import datetime, timezone

from assemble_archive import archive_origin, records, normalize
import reconcile

root,baseline,archive,out = map(Path,sys.argv[1:5])
url=sys.argv[5]
cutoff=datetime.fromisoformat(sys.argv[6]).replace(tzinfo=timezone.utc)
_,history=reconcile.replay(root,baseline)
result={}
counts=Counter()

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

for index,subindex,r in records(archive):
    original=archive_origin(r,cutoff)
    if not original:
        continue
    n,canonical,route,stamp=original
    if ("Kickstarter",n) in history:
        counts["reviewed_native_rows"]+=1
        continue
    profile=r.get("profile") or {}
    link=profile.get("link_url") or ""
    if not link:
        continue
    where=output_format(link if link.startswith(("https://","http://")) else "https://"+link)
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
