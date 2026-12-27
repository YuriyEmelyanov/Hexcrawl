"""Join independent archived pitches to one confirmed native launch by exact title and epoch."""
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import gzip
from html import unescape
from urllib.parse import urlsplit
import json
from pathlib import Path
import re
import sys
import unicodedata

import reconcile

def normalized(text):
    raw=unicodedata.normalize("NFKC",unescape(text or "")).casefold()
    raw=re.sub(r'\\[nr]|"{2,}',lambda m: '"' if m[0].startswith('"') else ' ',raw)
    return " ".join(raw.split())

def lexical(text):
    return " ".join(re.findall(r"[^\W_]+",normalized(text)))

def offers(row):
    return (
        row.get("pitch"),
        row.get("profile_blurb"),
        *(row.get("alternate_offer_texts") or []),
    )

def scoped(epoch):
    return 1262304000 <= epoch < 1796342400

def source_keys(source):
    stats=Counter()
    variants=defaultdict(list)
    for position,row in enumerate(csv.DictReader(source.open()),2):
        stats["source_rows"]+=1
        when=row.get("launched_at") or ""
        if not when.isdigit() or not row["name"] or not scoped(int(when)):
            stats["missing_date_or_outside_scope"]+=1
            continue
        key=normalized(row["name"]),int(when)
        variants[key].append((position,row))
    return stats,variants

def native_rows(p, epochs):
    if p.suffix != ".gz":
        for i,row in enumerate(map(json.loads,p.open()),1):
            yield i, row
        return
    with gzip.open(p,"rt",encoding="utf-8") as file:
        for i,line in enumerate(file,1):
            raw=json.loads(line)
            packet=raw.get("data") or raw
            if not isinstance(packet,dict):
                continue
            for j,row in enumerate(packet.get("projects") or [packet]):
                year=row.get("launched_at")
                if not str(year).isdigit() or int(year) not in epochs:
                    continue
                route=(row.get("urls") or {}).get("web",{}).get("project") or ""
                parsed=urlsplit(route)
                if parsed.hostname not in {"www.kickstarter.com","kickstarter.com"} or not parsed.path.startswith("/projects/"):
                    continue
                stamp=datetime.fromtimestamp(int(year),tz=timezone.utc)
                yield i,dict(platform="Kickstarter",native_id=row.get("id"),canonical_url=route,
                             title=row.get("name"),launch_utc=stamp.isoformat(),
                             pitch=row.get("blurb"),profile_blurb=(row.get("profile") or {}).get("blurb"),
                             category=(row.get("category") or {}).get("slug"),state=row.get("state"),
                             source_capture=p.name,source_line=i,source_row_in_line=j)

def build_native(variants,frames):
    native=defaultdict(dict)
    epochs={when for _,when in variants}
    for p in frames:
        for i,row in native_rows(p,epochs):
            title=normalized(row.get("title"))
            if not title or not row.get("launch_utc") or not row.get("native_id") or not row.get("canonical_url"):
                continue
            key=title,int(datetime.fromisoformat(row["launch_utc"]).timestamp())
            if key not in variants:
                continue
            ident,canonical=reconcile.record_identity(row,p)
            prior=native[key].setdefault(ident,dict(row,archive_local_frame=p.as_posix(),archive_local_row=i,known_pitches=set()))
            prior["known_pitches"].update(normalized(s) for s in offers(row) if isinstance(s,str) and s.strip())
    return native

def main(repo, prev, source, output, frames):
    _, reviewed = reconcile.replay(repo,prev)
    known_legacy=Path(__file__).with_name("legacy-credited-native.json.gz")
    reviewed.update({("Kickstarter",item): None for item in json.load(gzip.open(known_legacy,"rt"))})
    stats,variants=source_keys(source)
    native=build_native(variants,frames)
    grouped={}
    pending=[]
    for key,rows in variants.items():
        matches=native.get(key,{})
        if len(matches)!=1:
            reason=("missing_exact_native_join" if not matches else "multiple_native_ids_on_exact_title_and_epoch")
            stats[reason]+=len(rows)
            pending.extend({"csv_row":i,"title":r["name"],"launch_epoch":key[1],"reason":reason} for i,r in rows)
            continue
        ident, proof=next(iter(matches.items()))
        if ident in reviewed:
            stats["already_reviewed_native_match"]+=len(rows)
            continue
        stats["unreviewed_exact_matches"]+=len(rows)
        old=proof["known_pitches"]
        old_terms={lexical(f) for f in old}
        for pos,row in rows:
            text=normalized(row["blurb"])
            if not text:
                stats["empty_pitches"]+=1
            elif lexical(text) in old_terms:
                stats["unchanged_pitches"]+=1
            else:
                stats["different_pitch_rows"]+=1
                item=grouped.setdefault(ident,{
                    **{k:v for k,v in proof.items() if k not in {"known_pitches","alternate_offer_texts"}},
                    "source_set":"https://osf.io/download/dk2na/",
                    "old_archive_texts":sorted(old),
                    "independent_original_variants":[],
                })
                item["independent_original_variants"].append({"csv_row":pos,"title":row["name"],"launch_epoch":key[1],"text":row["blurb"],"sub_category":row["categoryName"]})
    for name,rows in (("alternative-creator-pitches.ndjson",grouped.values()),("osf-identity-holds.ndjson",pending)):
        with (output/name).open("w") as out:
            for r in rows:
                print(json.dumps(r,ensure_ascii=False),file=out)
    stats["unique_campaigns_with_alternative_wording"]=len(grouped)
    (output/"original-join-audit.json").write_text(json.dumps(stats,ensure_ascii=False,indent=2)+"\n")

if __name__=="__main__":
    main(*(Path(x) for x in sys.argv[1:5]),[Path(x) for x in sys.argv[5:]])
