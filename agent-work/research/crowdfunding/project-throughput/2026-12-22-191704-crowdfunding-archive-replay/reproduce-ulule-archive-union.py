"""Reproduce the observed Ulule population subset for the full-scope lower bound."""
import gzip
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

root, output = map(Path, sys.argv[1:3])
reviewed_keys = set(json.loads(Path(sys.argv[3]).read_text()))
start = datetime(2010, 1, 1, tzinfo=timezone.utc)
end = datetime(2026, 12, 4, tzinfo=timezone.utc)
seen = defaultdict(list)
slugs = defaultdict(set)
pitches = defaultdict(set)
partitions = defaultdict(list)

def normalized(value):
    return " ".join(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", value or "").casefold()))

def time_date(value):
    try:
        date = datetime.fromisoformat(value)
        return date.astimezone(timezone.utc) if date.tzinfo else None
    except (TypeError, ValueError):
        return None

for p in sorted((*root.glob('ulule-public-catalogue-2026-12-22-offset*.json'), *root.glob('ulule-2026-12-22-tag-*-offset-*.json'))):
    pages = json.loads(p.read_bytes())
    for page in pages if isinstance(pages, list) else [pages]:
        tag = page.get("requested_tag_id", "global")
        partitions[str(tag)].append((page["meta"]["offset"], len(page["projects"]), page["meta"].get("next"), page["meta"].get("total_count")))
        for row in page["projects"]:
            nid, slug, launch = row.get("id"), row.get("slug"), time_date(row.get("date_start"))
            route = urlsplit(row.get("absolute_url") or row.get("url") or "").path.rstrip("/").rsplit("/", 1)[-1]
            if not (isinstance(nid, int) and slug and route==slug and launch and start<=launch<end and row.get("finished") is True):
                continue
            seen[nid].append((launch, slug, p.name, str(tag)))
            slugs[slug].add(nid)
            lang = row.get("lang") or "fr"
            name = row.get("name_"+lang) or row.get("title") or row.get("name_fr") or row.get("name_en")
            subtitle = row.get("subtitle_"+lang) or row.get("subtitle") or row.get("subtitle_fr") or row.get("subtitle_en")
            sig = normalized(name), normalized(subtitle)
            if all(sig):
                pitches[sig].add(nid)

alias_holds = {k for candidates in (*slugs.values(), *pitches.values()) if len(candidates)>1 for k in candidates}
conflicted = {k for k, entries in seen.items() if len({(d, s) for d,s,_,_ in entries})>1}
valid = {k:v[0] for k,v in seen.items() if k not in alias_holds|conflicted}
annual = Counter(date.year for date,_,_,_ in valid.values())
reviewed_in_union = set(valid) & reviewed_keys
reviewed_annual = Counter(valid[k][0].year for k in reviewed_in_union)
raw_end = {}
for tag, pages in partitions.items():
    pages.sort()
    raw_end[tag] = dict(pages=len(pages),rows=sum(p[1] for p in pages),last=pages[-1][0],next=pages[-1][2],reported_total=pages[-1][3])
for tag in raw_end:
    raw_end[tag]["native_ids_in_union_attributed_to_this_tag"] = sum(t==tag for *_,t in valid.values())
manifest = dict(archive_reviewed_unique=len(reviewed_in_union), archive_checked_fraction=len(reviewed_in_union)/len(valid), archive_reviewed_by_utc_launch_year=dict(sorted(reviewed_annual.items())), native_keys_unknown_review=len(valid)-len(reviewed_in_union), union_native_ids=len(valid), original_launch_year_counts=dict(sorted(annual.items())), native_keys_with_unresolved_alias=len(alias_holds), conflicting_launch_or_routes=len(conflicted), partitions=raw_end)
output.with_suffix('.json').write_text(json.dumps(manifest,ensure_ascii=False))
with gzip.open(output.with_suffix('.json.gz'),'wt') as f:
    json.dump([[k,d.isoformat(),s,p,t] for k,(d,s,p,t) in sorted(valid.items())],f,ensure_ascii=False)
print(json.dumps({key:manifest[key] for key in ('union_native_ids','original_launch_year_counts','native_keys_with_unresolved_alias','conflicting_launch_or_routes')},ensure_ascii=False))
