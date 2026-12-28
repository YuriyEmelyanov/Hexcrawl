"""Check which native identity or launch fields are present in older public HTML."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from urllib.request import build_opener,Request

from lxml import html
from kickstarter_wayback import SafeArchivedRedirect,archive_url,project_url

root=Path(sys.argv[1])
groups=defaultdict(list)
for line in (root/"retrieved-results.ndjson").open():
    if not line.endswith("\n"):
        continue
    row=json.loads(line)
    if row.get("error")=="unresolved_legacy_campaign_identity" and row.get("source_sha256"):
        groups[row["capture"][:4]].append(row)
sample=[]
for year in ("2010","2011","2012"):
    rows=sorted(groups[year],key=lambda r:r["source_bytes"])
    if len(rows)>=4:
        sample.extend([rows[len(rows)//2-1], rows[3*len(rows)//4-1]])

def source_probe(row):
    url=row["archive_url"]
    record={"capture":row["capture"],"archive_url":url,"original_url":row["original_url"],
            "expected_sha256":row["source_sha256"]}
    if not archive_url(url):
        return {**record,"error":"outside_public_capture_scope"}
    try:
        req=Request(url,headers={"User-Agent":"Mozilla/5.0"})
        with build_opener(SafeArchivedRedirect()).open(req,timeout=12) as result:
            final=result.url
            if not archive_url(final) or project_url(archive_url(final)[2])!=project_url(row["original_url"]):
                return {**record,"error":"redirect_outside_original_route"}
            body=result.read(1500001)
        if sha256(body).hexdigest()!=row["source_sha256"]:
            return {**record,"error":"response_digest_changed"}
        page=html.fromstring(body,parser=html.HTMLParser(encoding="utf-8"))
        text=body.decode("utf-8","replace")
        markers={
            "body_project_context_ids": sorted(set(re.findall(r"\bProject(\d+)_cxt\b"," ".join(page.xpath("//body/@class"))))),
            "native_context_tracking_ids":sorted(set(re.findall(r"(?i)(?:project_id|projectId)[\"']?\s*[:=]\s*[\"']?(\d{3,15})",text)))[:12],
            "native_launch_field_tokens":sorted(set(re.findall(r"(?i)\b(?:launched[_-]at|launch[_-]date|data-start(?:ed)?-at|date-started)\b",text)))[:12],
            "publication_meta_date_fields":page.xpath('//meta[contains(@property,"published") or contains(@itemprop,"date")]/@property | //meta[contains(@itemprop,"date")]/@itemprop')[:14],
            "time_markup":[{k:n.get(k) for k in ("datetime","class","itemprop") if n.get(k)}
                            for n in page.xpath("//time[@datetime or @itemprop]")][:12],
            "legacy_campaign_story_blocks":len(page.xpath('//*[contains(@class,"full-description") or @id="about" or @id="story"]')),
            "native_legacy_rewards_count":len(page.xpath('//*[contains(@class,"pledge-reward") or contains(@class,"reward-description")]'))
        }
        return {**record,"verified_same_archive_body":True,"markers":markers}
    except (OSError,ValueError) as error:
        return {**record,"error":str(error)[:160]}

with ThreadPoolExecutor(max_workers=5) as pool:
    records=list(pool.map(source_probe,sample))
note={"sample_policy":"Two distinct public original captures per oldest year, selected around the median and the 75th percentile of response size.",
      "source_counts_from_frozen_sample_frame":{year:len(rows) for year,rows in groups.items()},
      "sampled_original_responses":len(records),"verified_original_source_markers":records,
      "scope":"Marker counts are diagnostic only. A matching archived project identifier or deadline does not prove a specific launch date or a crowdfunding scope verdict."}
(root/"legacy-identity-layout-probe-v2.json").write_text(json.dumps(note,ensure_ascii=False,indent=2)+"\n")
print(note["sampled_original_responses"],sum(r.get("verified_same_archive_body",False) for r in records))
