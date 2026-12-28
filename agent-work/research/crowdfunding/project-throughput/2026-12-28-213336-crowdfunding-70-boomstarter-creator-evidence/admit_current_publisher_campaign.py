"""Verify same-campaign identity from the platform's public original metadata."""
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import gzip
import json
import sys
from lxml import html
from recover_bulk_captures import original_project

local=Path(sys.argv[1])
case_path=local/"fearsome-wilderness-publisher-evidence.json"
case=json.loads(case_path.read_text())
campaign=case["campaign"]
original=(local/"sources/fearsome-campaign.html").read_bytes()
page=html.fromstring(original,parser=html.HTMLParser(encoding="utf-8"))
project,witness=original_project(original,page)
assert page.xpath('//link[@rel="canonical"]/@href')==[campaign["canonical_url"]]
assert project["name"]==case["title"]
assert project["urls"]["web"]["project"]==campaign["canonical_url"]
assert project["backers_count"]==campaign["gross_sponsorships"] and project["state"]=="successful"
date=datetime.fromtimestamp(project["launched_at"],tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
assert date[:10]==campaign["launch_date_as_reported"]
native=str(project["id"])
with gzip.open(local/"prior-replay-cache.json.gz","rt") as s:
    data=json.load(s)
with gzip.open(local/"legacy-credited-native.json.gz","rt") as s:
    historical={str(n) for n in json.load(s)}
credited=historical|{str(n) for p,n in data["native_keys"] if p=="Kickstarter"}
assert native in set(data["named_population"][date[:4]]) and native not in credited
assert not any(p=="Kickstarter" and url.rstrip("/")==campaign["canonical_url"] for p,url in data["routes"])
case["campaign"].update(native_id=project["id"],launch_utc=date,outcome=project["state"],source_witness=witness,
                        captured_public_page_sha256=sha256(original).hexdigest())
case["inventory_reconciliation"].update(status="confirmed_native_launch_not_previously_credited",
                                     coverage_credit=1,next="Carry the confirmed regional evidence to the v8 checkpoint.")
case_path.write_text(json.dumps(case,ensure_ascii=False,indent=2)+"\n")
row={**case["campaign"],"title":case["title"],"verdict":"included",
     "rule":"publisher_released_rpg_with_ready_regional_hexcrawl",
     "scope_evidence_ref":case_path.name,
     "scope_evidence":case["evidence"]["ready_play"]}
(local/"current-publisher-scope-decisions.ndjson").write_text(json.dumps(row,ensure_ascii=False)+"\n")
print({"native_id":project["id"],"known_population":"confirmed","credited_current_batch":1},flush=True)
