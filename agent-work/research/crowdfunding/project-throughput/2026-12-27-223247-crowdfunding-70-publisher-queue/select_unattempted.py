"""Prioritize an existing archive link queue after previous attempts and decision replay."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit
from adjudicate_author_links import tokens
import reconcile

root,repo,previous,prior = map(Path,sys.argv[1:5])
limit=int(sys.argv[5])
_, reviewed=reconcile.replay(repo,previous)
credited=set(json.load(gzip.open(root/"legacy-credited-native.json.gz","rt")))
historic=json.loads((root/"historical-exact-holds.json").read_text())
attempted=set()
availability=defaultdict(Counter)

for curr in (prior/"creator-fetch-cursor.ndjson.gz", Path("batch70/next38/creator-fetch-cursor.ndjson.gz"), Path("batch70/next37/creator-pages.ndjson")):
    with (gzip.open(curr,"rt") if curr.suffix==".gz" else curr.open()) as source:
        for record in map(json.loads,source):
            url=record.get("source_url") or record["publisher_link"]
            if record.get("status")=="not_yet_requested":
                continue
            attempted.add(url)
            host=urlsplit(url).hostname or ""
            availability[host][str(record.get("http",record.get("status","unknown")))]+=1
rows=list(map(json.loads,gzip.open(root/"indexed-archive-creator-links.ndjson.gz","rt")))
same=Counter(r["publisher_link"] for r in rows)
counts=Counter()
pool=[]
for row in rows:
    native=row["native_id"]
    url=row["publisher_link"]
    if native in credited or str(native) in historic or ("Kickstarter",native) in reviewed:
        counts["already_credited_or_documented"]+=1
        continue
    if url in attempted:
        counts["link_already_attempted"]+=1
        continue
    if same[url]!=1:
        counts["shared_link"]+=1
        continue
    if re.search(r"[\x00-\x20\x7f]",url):
        counts["invalid_archived_locator"]+=1
        continue
    page=urlsplit(url)
    domain=page.hostname or ""
    if re.search(r"facebook|blogspot|instagram|tumblr|twitter|pinterest|tiktok|discord|youtube|youtu\.be",domain,re.I):
        counts["weak_public_profile_locator"]+=1
        continue
    label=" ".join(tokens(row["title"]))
    slug=" ".join(tokens(unquote(page.path).replace("-"," ").replace("_"," ")))
    overlap=len(set(label.split())&set(slug.split()))
    product=bool(re.search(r"/(?:products?|listing|object|campaign|app|dp|l|book|store|shop)/[^/]+",page.path,re.I))
    supply=availability[domain]
    historical=len(supply)>0
    read_ratio=(supply["200"]+1)/(sum(supply.values())+2)
    d=2*min(overlap,4)+4*product+3*bool(re.search(r"\.itch\.io$|drivethrurpg\.com|steampowered\.com|myminifactory\.com",domain))
    d+= 4*(read_ratio-0.5) if historical else 0
    if re.search(r"\b(rpg|hexcrawl|shadowdark|mausritter|hex map|local adventure)\b", label,re.I) and overlap:
        d+=2
    pool.append((d,row["launch_utc"],native,row))
pool.sort(key=lambda t:(t[0],t[1],t[2]),reverse=True)
selection=[r[-1] for r in pool[:limit]]
with gzip.open(root/"priority-tranche.ndjson.gz","wt") as out:
    for row in selection:
        print(json.dumps(row,ensure_ascii=False),file=out)
summary={"raw_links":len(rows),"screened_new_distinct_eligible":len(pool),"requested":len(selection),
         "prior_tranche_cursor":str(prior/"creator-fetch-cursor.ndjson.gz"),"pre_request_holds":counts,
         "selection":"Prefer exact single product slug/name, dedicated publisher product routes and hosts with readable HTML."}
(root/"priority-audit.json").write_text(json.dumps(summary,indent=2)+"\n")
print(json.dumps(summary))
