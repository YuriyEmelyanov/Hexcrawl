"""Review independently retrieved Ulule category search pages."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path
import random
import re
from urllib.parse import urlsplit

from ulule_native_public_v2 import GAME_GUARD, VISUAL_HOLD, classify, normalize
from ulule_native_public_v3 import detect as narrow1
from ulule_native_public_v4 import detect as narrow2


def decode_pages(paths):
    for path in paths:
        raw = gzip.open(path,"rt",encoding="utf-8").read() if path.suffix==".gz" else path.read_text()
        payload = json.loads(raw)
        yield from (payload if isinstance(payload,list) else [payload])


def localized(row, prefix):
    primary = row.get("lang")
    for lang in (primary, "fr","en","es","it","de","pt","ca","nl"):
        if lang and row.get(prefix+"_"+lang):
            return row[prefix+"_"+lang]


def signature(row):
    return normalize(localized(row,"name") or ""),normalize(localized(row,"subtitle") or "")


def check_offer(row):
    title,pitch=localized(row,"name") or "",localized(row,"subtitle") or ""
    if not pitch or len(pitch)<20:
        return None
    union = " ".join(v for k,v in row.items() if isinstance(v,str) and k.startswith(("name_","subtitle_")))
    if GAME_GUARD.search(union) or VISUAL_HOLD.search(union):
        return None
    specific = classify({"title":title,"subtitle":pitch,"tag":row.get("tag")})
    if specific:
        return specific
    for finder in (narrow1,narrow2):
        hit=finder(title,pitch,row.get("tag"))
        if hit:
            return "E:ulule_original_pitch_partition_"+hit[0], hit[1]
    return None


def main():
    c=argparse.ArgumentParser(description=__doc__)
    c.add_argument("input",type=Path)
    c.add_argument("decision_ids",type=Path)
    c.add_argument("history",type=Path)
    c.add_argument("output",type=Path)
    a=c.parse_args()
    prior_ids=set(json.loads(a.decision_ids.read_text()))
    old=json.loads(a.history.read_text())
    prior_ids.update(int(x["project_media_namespace_id"]) for x in old if str(x.get("project_media_namespace_id","")).isdigit())
    prior_slugs={x["native_route"] for x in old if x.get("native_route")}
    pages=sorted(decode_pages(a.input.glob("ulule-2026-12-22-tag-*-offset-*.json")),key=lambda x:(x["requested_tag_id"],x["meta"]["offset"]))
    baseline={row["id"]:row for page in decode_pages(a.input.glob("ulule-public-catalogue-2026-12-22-offset*.json")) for row in page["projects"]}
    ids=defaultdict(list)
    slugs=defaultdict(set)
    signatures=defaultdict(set)
    counts=Counter()
    for page in pages:
        for row in page["projects"]:
            ids[row["id"]].append((page,row))
            slugs[row.get("slug")].add(row["id"])
            key=signature(row)
            if all(key):
                signatures[key].add(row["id"])
    for row in baseline.values():
        slugs[row.get("slug")].add(row["id"])
        key=(normalize(row.get("title") or ""),normalize(row.get("subtitle") or ""))
        if all(key):
            signatures[key].add(row["id"])
    out=[]
    audit={}
    seen_years=Counter()
    new_years=Counter()
    open_ids=[]
    for nid,positions in ids.items():
        page,row=positions[0]
        day=row.get("date_start")
        if not day or not ("2010-01-01"<=day<"2026-12-04"):
            counts["outside_scope_or_original_date_unknown"]+=1
            continue
        if not all(rr["id"]==nid and rr.get("date_start")==day and rr.get("slug")==row.get("slug") and rr.get("finished") for _,rr in positions):
            counts["inconsistent_date_or_native_identity"]+=1
            continue
        year=datetime.fromisoformat(day).year
        seen_years[year]+=1
        if nid not in baseline:
            new_years[year]+=1
        if nid in prior_ids or row.get("slug") in prior_slugs:
            counts["already_decided"]+=1
            continue
        slug=row.get("slug")
        if not slug or len(slugs[slug])!=1 or len(signatures[signature(row)])>1 or urlsplit(row.get("absolute_url") or "").path.rstrip("/").rsplit("/",1)[-1]!=slug:
            counts["possible_alias_or_url_mismatch"]+=1
            continue
        if nid in baseline:
            old=baseline[nid]
            if old.get("date_start")!=day or old.get("slug")!=slug:
                counts["inconsistent_date_or_native_identity"]+=1
                continue
        if len({signature(rr) for _,rr in positions})!=1:
            counts["inconsistent_translated_pitch"]+=1
            continue
        hit=check_offer(row)
        if not hit:
            counts["creator_scope_unresolved"]+=1
            title=localized(row,"name") or ""
            original=localized(row,"subtitle") or ""
            reason="possible_game_or_mixed_scope" if GAME_GUARD.search(title+" "+original) or VISUAL_HOLD.search(title+" "+original) else "creator_text_does_not_identify_exact_funded_offer"
            if len(original)<20:
                reason="abbreviated_or_missing_creator_pitch"
            if nid not in baseline:
                open_ids.append([nid,year,page["requested_tag_id"],page["meta"]["offset"],reason])
            continue
        status,basis=hit
        out.append({
            "platform":"Ulule","native_id":nid,"title":localized(row,"name"),"launch_utc":day,
            "launch_year":year,"archived_category":row.get("tag"),"canonical_url":row["absolute_url"],
            "source_url":page["source_url"],"source_locator":{"requested_tag_id":page["requested_tag_id"],"offset":page["meta"]["offset"],"fields":["date_start","id","name_<lang>","subtitle_<lang>","main_tag","absolute_url"]},
            "status":status,"basis":basis,"outcome_as_reported":"finished (public search ended)","previous_global_archive_contains_id":nid in baseline,
        })
        audit[nid]=[localized(row,"name"),localized(row,"subtitle"),status]
        counts[status]+=1
    out.sort(key=lambda r:(r["previous_global_archive_contains_id"],r["launch_year"],r["native_id"]))
    print("new archive IDs by year",dict(new_years))
    print("outcomes",len(out),dict(counts))
    picks=random.Random(631).sample(out,min(len(out),70))
    for row in picks:
        print(row["native_id"],row["launch_year"],repr(audit[row["native_id"]]))
    a.output.write_text(json.dumps({"rows":out,"audit":audit,"counts":counts,"seen_by_year":seen_years,"new_ids_by_year":new_years,
      "open_native_ids":open_ids,"open_fields":["native_id","launch_year","tag_id","source_offset","reason"],
      "pages":len(pages),"physical_entries":sum(len(p["projects"]) for p in pages),"unique_ids":len(ids),"novel_ids":len(ids.keys()-baseline.keys()),
      "results_by_source_tag":Counter(p["requested_tag_id"] for p in pages)},ensure_ascii=False))


if __name__=="__main__":
    main()
