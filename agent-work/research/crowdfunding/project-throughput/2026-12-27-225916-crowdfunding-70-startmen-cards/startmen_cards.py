"""Read archived tracker cards without conflating tracker, creator, and campaign IDs."""
import argparse
from collections import Counter
import concurrent.futures
from datetime import datetime
import gzip
from hashlib import sha256
import json
from pathlib import Path
import random
import re
from urllib.parse import urlsplit
from urllib.request import Request,urlopen

from lxml import html

LINKS = {
    "planeta.ru": ("Planeta.ru", "campaigns"),
    "boomstarter.ru": ("Boomstarter", "projects"),
}
PORTFOLIO = "https://web.archive.org/web/"
DATE = re.compile(r"\b20(?:1[2-9])-[01]\d-[0-3]\d\b")
CDX_CARD = re.compile(r"\)/(?:project)/([1-9]\d*)$")

def wording(value):
    return " ".join(value.split())

def text_string(el):
    return wording(" ".join(el.itertext()))

def source_route(url):
    try:
        split=urlsplit(url)
        domain=split.hostname.removeprefix("www.")
    except (ValueError,AttributeError):
        return None
    if split.scheme not in {"https","http"} or domain not in LINKS:
        return None
    platform, prefix=LINKS[domain]
    parts=split.path.strip("/").split("/")
    expected=(2 if prefix=="campaigns" else 3)
    if len(parts)!=expected or parts[0]!=prefix or not all(parts):
        return None
    if any(n in {"discover","search","new","page","index"} for n in parts[1:]):
        return None
    return platform, f"https://{domain}/"+"/".join(parts)

def label(doc, string):
    for el in doc.xpath("//font"):
        if text_string(el)==string:
            parents=el.xpath("./parent::div/following-sibling::div[1]")
            if parents:
                return text_string(parents[0])
    return ""

def numeric_stat(doc,title):
    for el in doc.xpath("//div[not(*)]"):
        if text_string(el)==title:
            before=el.xpath("./preceding-sibling::div[1]")
            if before:
                return text_string(before[0])
    return ""

def parse(data,t):
    doc=html.fromstring(data,parser=html.HTMLParser(encoding="utf-8"))
    mapped={}
    for el in doc.xpath("//a[@href]"):
        info=source_route(el.get("href"))
        if info:
            mapped.setdefault(info,[]).append(el)
    if len(mapped)!=1:
        return dict(status="no_unique_native_campaign_link",candidate_links=len(mapped))
    (platform,canonical_url),elements=next(iter(mapped.items()))
    link=next((x for x in elements if x.getparent().tag in {"h2","h3","h1"}),None)
    title=text_string(link) if link is not None else ""
    declared=""
    if link is not None:
        h=link.getparent()
        bucket=h.xpath("./parent::div/following-sibling::div[1]//div[@id='white']")
        if bucket:
            declared=text_string(bucket[0])
    if not title:
        title=next((text_string(el) for el in doc.xpath("//h3") if text_string(el)),"")
    pitch=label(doc,"Краткий питч") or declared
    launch_observed=label(doc,"Дата начала") or label(doc,"Дата старта")
    end_observed=label(doc,"Дата окончания")
    supporters=numeric_stat(doc,"Спонсоров")
    received=numeric_stat(doc,"Собрано")
    outcome_display=numeric_stat(doc,"До окончания")
    media_ids=sorted(set(re.findall(
        r"(?:boomstarter\.s3\.amazonaws\.com|boomstarter\.blob\.core\.windows\.net/boomstarter)/uploads/project/photo/(\d+)/",data.decode("utf-8",errors="replace")
    ))) if platform=="Boomstarter" else []
    media_id=media_ids[0] if len(media_ids)==1 else None
    scoped_launch=(bool(re.search(r"[1-9]",supporters+received)) or
                   bool(DATE.search(launch_observed+" "+end_observed)) or
                   bool(re.search(r"день|дня|дней|заверш",outcome_display,re.I)))
    return dict(status="card_with_original_campaign_link",platform=platform,canonical_url=canonical_url,
                title=title,pitch=pitch,platform_media_campaign_id=media_id,tracker_launch_label=launch_observed,
                tracker_deadline_label=end_observed,tracker_supporters_display=supporters,tracker_money_display=received,
                tracker_outcome_display=outcome_display,launch_in_scope_indicated=scoped_launch)

def cards(index):
    rows=json.loads(index.read_text())
    output=[]
    seen=set()
    for key,capture,url,*_ in rows[1:]:
        match=CDX_CARD.search(key)
        if not match or match[1] in seen:
            continue
        seen.add(match[1])
        output.append(dict(tracker_id=int(match[1]),archive_capture=capture,tracker_url=url,
                           archive_url=f"{PORTFOLIO}{capture}id_/{url}"))
    return output

def fetch(record):
    try:
        with urlopen(Request(record["archive_url"],headers={"User-Agent":"Mozilla/5.0"}),timeout=14) as r:
            final=r.url
            expected=f"/project/{record['tracker_id']}"
            if not urlsplit(final).path.rstrip("/").endswith(expected):
                return dict(record,status="redirect_outside_exact_tracker_card",final_url=final)
            content=r.read(240000)
            return dict(record,**parse(content,record["archive_capture"]),source_sha256=sha256(content).hexdigest(),
                        http_status=r.status,final_url=final)
    except Exception as e:
        return dict(record,status="retrieval_failed",observed_error=str(e))

def run(args):
    targets=cards(args.index)
    if args.sample:
        targets=random.Random(6322).sample(targets,min(args.sample,len(targets)))
    else:
        targets.sort(key=lambda x:x["tracker_id"])
    resume=set()
    if args.output.exists():
        resume={json.loads(l)["tracker_id"] for l in args.output.open()}
    if args.skip:
        resume.update(json.loads(l)["tracker_id"] for l in args.skip.open())
    queue=[r for r in targets if r["tracker_id"] not in resume]
    with args.output.open("a") as out, concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for i in range(0,len(queue),240):
            batch=queue[i:i+240]
            tasks=[pool.submit(fetch,record) for record in batch]
            for task in concurrent.futures.as_completed(tasks):
                record=task.result()
                print(json.dumps(record,ensure_ascii=False),file=out,flush=True)
            print(f"saved {i+len(batch)} of {len(queue)} new archive attempts",flush=True)

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("index",type=Path)
    cli.add_argument("output",type=Path)
    cli.add_argument("--sample",type=int)
    cli.add_argument("--workers",type=int,default=10)
    cli.add_argument("--skip",type=Path)
    run(cli.parse_args())
