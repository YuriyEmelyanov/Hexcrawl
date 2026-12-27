"""Review previously unadjudicated native Kickstarter IDs in the pinned bitmorse CSV."""
from collections import Counter, defaultdict
import csv
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit, urlunsplit

from creator_cache import root
from creator_local_language import make_row
from creator_specific_funded_media import classify as finite_screen_print
from creator_purpose_review import formats as purpose_formats, hard_guard
from review_csv import MIXED_BUNDLE
from review_genre_specific_deliverables import clean
from review_join import normalize
from review_feb2026_native_snapshot import HOLD,RPG,rule as direct
from review_creator_offer_v6 import rule as v6,GUARDS
from review_new_native_snapshots import load_registry
from review_feb2026_positive_purpose_v5 import rule as v5
from review_feb2026_positive_purpose_v4 import rule as v4
from review_feb2026_positive_purpose_v3 import rule as v3

SOURCE="https://huggingface.co/datasets/bitmorse/kickstarter_2022-2021/blob/e2f24073261225182047457245f810e5c8938047/kickstarter_2022-2021_unique_blurbs.csv"
SHA256="da0835eecf58b0e299a80f2cd93e28d62f34828486a17ea199e7e2e3c4a78d50"

def collect(path,known,counts):
    routes=defaultdict(set); candidates=defaultdict(list); normalized_pairs=defaultdict(set)
    with path.open(encoding="utf-8-sig",newline="") as s:
        csv_rows=csv.DictReader(s)
        while True:
            line=csv_rows.line_num+1
            r=next(csv_rows,None)
            if r is None:break
            counts["original_physical_records"]+=1
            try:
                k=int(r["id"])
                dt=datetime.fromtimestamp(int(r["launched_at"]),timezone.utc)
                parsed=urlsplit(json.loads(r["urls"])["web"]["project"])
                url=urlunsplit(("https",parsed.netloc.lower(),parsed.path.rstrip("/"),"",""))
                slug=(r.get("slug") or "").lower()
                title=clean(r["name"])
                pitch=clean(r["blurb"] or "")
                category=(r.get("category") or "").lower()
                state=r.get("state")
            except (TypeError,KeyError,ValueError,OverflowError,OSError,AttributeError):
                counts["invalid_source_row"]+=1; continue
            if (not title or k<=0 or not (2010<=dt.year<=2026) or
                parsed.netloc.lower() not in ("www.kickstarter.com","kickstarter.com") or
                not parsed.path.startswith("/projects/") or len(parsed.path.strip("/").split("/"))!=3 or
                not slug or not url.lower().endswith("/"+slug)):
                counts["out_of_scope_or_invalid_native_route"]+=1;continue
            rnorm=(normalize(title),normalize(pitch))
            if all(rnorm):normalized_pairs[rnorm].add(k)
            routes[parsed.path.rstrip("/")].add(k)
            if k in known:
                counts["prior_key_rows"]+=1;continue
            if not pitch:
                counts["no_creator_pitch"]+=1
            ts=dt.isoformat().replace("+00:00","Z")
            candidates[k].append((k,title,ts,category,state,url,pitch,SOURCE+f"#L{line}",line,None,None,"bitmorse"))
    return candidates,routes,normalized_pairs

def classify(row):
    _,title,_,category,_,_,pitch,*_=row
    together=f"{title} {pitch}"
    if len(pitch)<29 or len(pitch.split())<5:return None,"short_or_empty_original_pitch",""
    if HOLD.search(together) or RPG.search(together) or MIXED_BUNDLE.search(together) or any(x.search(together) for x in GUARDS):
        return None,"protected_possible_tabletop_regional_application",""
    status,basis,_=direct(title,pitch,category)
    if status:return status,basis,"previous_native_direct"
    for func in (v3,v4,v5,v6):
        result,basis=func(title,pitch,category)
        if result:return result,basis,func.__module__
    candidate=finite_screen_print([row])
    if candidate:
        _,status,basis=candidate
        return status,basis,"explicit_fixed_medium"
    if not hard_guard.search(together):
        for name,prefix,offer,spec in purpose_formats:
            if not category.startswith(prefix):continue
            hit=offer.search(pitch)
            if not hit:continue
            part=spec.search(title+" "+pitch[:hit.start()]+" "+pitch[hit.end():])
            if part:
                return "E:creator_describes_"+name,f"Creator names {hit.group()!r}. Further identifying evidence is {part.group()!r}.","explicit_purpose"
    return None,"independent_funded_product_unresolved",""

def main():
    csv.field_size_limit(3<<20)
    p=Path(sys.argv[1])
    with p.open("rb") as s:
        actual=hashlib.file_digest(s,"sha256").hexdigest()
    if actual!=SHA256:raise ValueError("Pinned CSV SHA256 did not match")
    known,known_routes=load_registry([root/x for x in ("verified-1323-baseline-ids.json","../1123/final-run-ids-2847.json","../1123/new-ks-known.json","../0819-planeta/0924-csv-exclude-ids.json","../0924-bulk/active-run-closed.json")])
    for name in ("queue-1518-finaldraft.json","1621-reviewed-production.json"):
        known.update(x["native_id"] for x in json.load(open(root/name)) if x["platform"]=="Kickstarter")
    for fragment in "abcd":
        known.update(x["native_id"] for x in json.load(open(root/f"1621-purpose-{fragment}.json"))["rows"])
    finite=json.load(open(root/"1621-creator-specific-media.json"))["rows"]
    known.update(x["native_id"] for i,x in enumerate(finite) if i not in (4,5,6,9,10,14,17,19,22,36,37,43,59,80,84,96,99,102,104,111))
    known.update(x["native_id"] for x in json.load(open(root/"1621-creator-local-language.json"))["rows"])
    counts=Counter()
    native,routes,pairs=collect(p,known,counts)
    rows=[];pending=[];audit={}; by_year=Counter(); how=Counter()
    for k,data in native.items():
        first=data[0]
        if len({(normalize(z[1]),z[2],z[5]) for z in data})!=1 or len(routes[urlsplit(first[5]).path])!=1 or urlsplit(first[5]).path in known_routes or len(pairs[(normalize(first[1]),normalize(first[6]))])>1:
            pending.append([k,first[8],first[2][:4],"native_identity_or_alias_requires_review"])
            continue
        v=[classify(r) for r in data]
        if len(set(v))!=1 or not v[0][0]:
            pending.append([k,first[8],first[2][:4],v[0][1] if len(set(v))==1 else "discordant_duplicate_creator_claim"])
            continue
        status,basis,method=v[0]
        row=make_row(first,status,basis)
        row["source_locator"]={"physical_csv_line":first[8]}
        row["outcome_as_reported"]="source_binary_state:"+str(first[4])
        row["decision_rule_family"]=method
        audit[k]=first[6]
        by_year[row["launch_year"]]+=1
        how[method]+=1
        rows.append(row)
    rows.sort(key=lambda r:(r["launch_year"],r["source_locator"]["physical_csv_line"]))
    dest=root/"bitmorse-native-new-candidates.json"
    dest.write_text(json.dumps(dict(rows=rows,pending=pending,audit=audit,counts=counts,by_year=by_year,rule_family=how,
         sha256=actual,source=SOURCE,eligible_distinct_not_previously_reviewed=len(native)),ensure_ascii=False))
    print(len(native),len(rows),len(pending),by_year,how,counts)

if __name__=="__main__":
    main()
