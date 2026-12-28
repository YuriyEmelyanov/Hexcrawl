"""Measure primary creator-page availability for a deterministic sample of open campaigns."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
import gzip
import json
from pathlib import Path
import random
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from lxml import html
from recover_bulk_captures import clean, class_elements, original_project, safe_route

local,input_path=map(Path,sys.argv[1:3])
with gzip.open(local/"prior-replay-cache.json.gz","rt") as s:
    data=json.load(s)
with gzip.open(local/"legacy-credited-native.json.gz","rt") as s:
    credited={str(v) for v in json.load(s)}
credited.update(str(n) for p,n in data["native_keys"] if p=="Kickstarter")
known={y:set(ids) for y,ids in data["named_population"].items()}
existing_routes={r["route"] for r in map(json.loads,(local/"overlap-cursor.ndjson").open())}
strata={"early":{},"later":{}}
for number,line in enumerate(input_path.open(),1):
    row=json.loads(line)
    identity=str(row["native_id"])
    year=row["launch_utc"][:4]
    route=safe_route(row.get("canonical_url") or "")
    if (identity in credited or identity not in known.get(year,set()) or not route or route in existing_routes
            or not row.get("source_sha256") or not row.get("prior_source_checkpoint")):
        continue
    if any(len(value or "")>=150 for value in (row.get("story"),*(row.get("alternate_topic_texts") or []))):
        continue
    bucket=strata["early" if year<="2018" else "later"]
    bucket.setdefault(identity,{"native_id":int(identity),"canonical_url":row["canonical_url"],
                                "expected_launch_utc":row["launch_utc"],"prior_source_checkpoint":row["prior_source_checkpoint"],
                                "earlier_local_row":row["retained_local_row"],"prior_witness_sha256":row["source_sha256"],
                                "sample_input_row":number})
chosen=[]
for bucket,rows in strata.items():
    picked=random.Random(741 if bucket=="early" else 742).sample(sorted(rows),min(48,len(rows)))
    chosen.extend({**rows[k],"sample_stratum":bucket} for k in picked)


def read(row):
    url=row["canonical_url"]
    try:
        req=Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; HexCrawl Research/1.0)",
                                 "Accept":"text/html,application/xhtml+xml","Accept-Encoding":"identity"})
        with urlopen(req,timeout=10) as response:
            if response.status!=200 or safe_route(response.geturl())!=safe_route(url):
                return {**row,"error":"different_route_or_http_response"}
            raw=response.read(2_000_001)
        if not raw or len(raw)>2_000_000:
            return {**row,"error":"missing_or_oversized_html"}
        if raw.startswith(b"\x1f\x8b"):
            raw=gzip.decompress(raw)
        page=html.fromstring(raw,parser=html.HTMLParser(encoding="utf-8"))
        canon=page.xpath('//link[@rel="canonical"]/@href')
        route=safe_route(url)
        if len(set(canon))!=1 or safe_route(canon[0])!=route:
            return {**row,"error":"canonical_route_not_verified"}
        meta,witness=original_project(raw,page)
        if not meta or int(meta["id"])!=row["native_id"]:
            return {**row,"error":"native_id_not_verified"}
        launched=meta.get("launched_at") or meta.get("launchedAt")
        stamp=datetime.fromtimestamp(int(launched),tz=timezone.utc) if str(launched).isdigit() else datetime.fromisoformat(launched.replace("Z","+00:00"))
        expected=datetime.fromisoformat(row["expected_launch_utc"].replace("Z","+00:00"))
        if stamp!=expected:
            return {**row,"error":"original_launch_time_mismatch"}
        for n in page.xpath("//script|//style|//noscript"):
            n.drop_tree()
        contents=[n for key in ("full-description","js-full-description") for n in class_elements(page,key)]
        contents.extend(page.xpath('//*[@id="story"]//*[@data-test-id="story-content"]'))
        story=max((clean(n.text_content()) for n in contents),key=len,default="")
        rewards=[clean(n.text_content()) for key in ("pledge__reward-description","NS-projects-reward") for n in class_elements(page,key)]
        if isinstance(meta.get("rewards"),list):
            rewards.extend(clean(t["description"]) for t in meta["rewards"] if isinstance(t,dict) and t.get("description"))
        return {**row,"platform":"Kickstarter","source_witness":witness,"source_sha256":sha256(raw).hexdigest(),
                "launch_utc":stamp.strftime("%Y-%m-%dT%H:%M:%SZ"),"status_as_reported":meta.get("state"),
                "title":meta["name"],"blurb":meta.get("blurb") or "","story":story[:20000],
                "rewards":list(dict.fromkeys(t[:700] for t in rewards if len(t)>=20)),
                "source_category":(meta.get("category") or {}).get("slug")}
    except HTTPError as exc:
        return {**row,"error":f"HTTP {exc.code}"}
    except (OSError,URLError,ValueError,TypeError,KeyError,IndexError) as exc:
        return {**row,"error":f"{type(exc).__name__}: {exc}"[:100]}


completed=[]
for start in range(0,len(chosen),24):
    with ThreadPoolExecutor(max_workers=8) as pool:
        wave=list(pool.map(read,chosen[start:start+24]))
    completed.extend(wave)
    throttled=sum(r.get("error") in {"HTTP 403","HTTP 429"} for r in wave)
    if throttled>=len(wave)//2:
        break
metrics={}
for stratum in strata:
    rows=[r for r in completed if r["sample_stratum"]==stratum]
    metrics[stratum]={"open_candidates_in_retained_corpus":len(strata[stratum]),"attempted":len(rows),
                     "native_and_time_verified":sum(bool(r.get("source_sha256")) for r in rows),
                     "creator_story_ge_150":sum(len(r.get("story",""))>=150 for r in rows),
                     "known_reward_descriptions":sum(bool(r.get("rewards")) for r in rows),
                     "transport":dict(Counter(r["error"] for r in rows if r.get("error")))}
with (local/"public-original-pilot.ndjson").open("w") as s:
    for row in completed:
        print(json.dumps(row,ensure_ascii=False),file=s)
audit={"sample_count":len(chosen),"attempted_count":len(completed),"by_launch_period":metrics,
       "receipt":"Urllib identity requests to the public canonical URLs, exact native ID and UTC launch timestamp required.",
       "guard":"Stop the pilot if the current wave returns forbidden or rate limiting for the majority. The archive continuation remains independent."}
(local/"public-original-pilot-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit,flush=True)
