"""Resolve a publisher-linked work by confirmed exact public store identity."""
from collections import Counter
import json
from pathlib import Path
import re
import sys
from adjudicate_author_links import MIXED,DIGITAL,GAME_NOUN,tokens,title_match

d=Path(sys.argv[1])
pending=d/"kickstarter-original-author-link-holds.ndjson"
rows={r["native_id"]:r for r in map(json.loads,pending.open())}
meta=list(map(json.loads,(d/"author-steam-metadata.ndjson").open()))
successes=set()
stats=Counter()
WITH_INTENT=re.compile(r"wish\s*list|play(?: the demo)?|buy (?:the game|now|on steam)|available on steam|steam page|PC (?:game|demo)|steam early access",re.I)
with (d/"author-steam-resolved.ndjson").open("w") as out,(
    d/"author-steam-metadata-evidence.ndjson"
).open("w") as evidence:
    for source in sorted(meta,key=lambda r:r["native_id"]):
        stats[source["status"]]+=1
        row=rows[source["native_id"]]
        safe={k:v for k,v in source.items() if k!="store_description"}
        print(json.dumps(safe,ensure_ascii=False),file=evidence)
        if source["status"]!="retrieved" or source.get("store_kind")!="game":
            continue
        if not any((source.get("platforms") or {}).values()):
            continue
        title=row.get("title") or ""
        pitch=row.get("pitch") or ""
        sold=source.get("store_title") or ""
        match=title_match(title,sold)
        if not match:
            continue
        original=title+" "+pitch
        label=row.get("publisher_link_text") or ""
        media=GAME_NOUN.search(original)
        if not ((media and WITH_INTENT.search(label)) or DIGITAL.search(original)):
            continue
        if MIXED.search(" ".join([original,label,row.get("profile_blurb") or "",source.get("store_description") or ""])):
            continue
        storage={**row,**safe,"matched_title":match,
                 "rule":"exact_creator_link_and_publisher_metadata_digital_game",
                 "status":"excluded_explicit_non_target_offer"}
        successes.add(row["native_id"])
        stats["new_resolved"]+=1
        print(json.dumps(storage,ensure_ascii=False),file=out)
with (d/"kickstarter-original-author-link-holds.ndjson").open("w") as output:
    for n,r in sorted(rows.items()):
        if n not in successes:
            print(json.dumps(r,ensure_ascii=False),file=output)
(d/"author-steam-audit.json").write_text(json.dumps(dict(stats),indent=2)+"\n")
print(json.dumps(dict(stats)))
