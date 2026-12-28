"""Look for paired native launch fields in already known public archived page layouts."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import random
import re
import sys
from urllib.request import build_opener, Request

from lxml import html
from kickstarter_wayback import SafeArchivedRedirect, project_url

work=Path(sys.argv[1])
rows=[]
for line in (work/"retrieved-results.ndjson").open():
    if not line.endswith("\n"):
        continue
    r=json.loads(line)
    if r.get("error")=="unresolved_legacy_campaign_identity" and not r.get("expected_capture_sha256") and r.get("source_sha256"):
        rows.append(r)
sample=random.Random(67).sample(rows,min(14,len(rows)))
def probe(row):
    info={k:row[k] for k in ("original_url","archive_url","capture","frame_native_id","source_sha256")}
    try:
        req=Request(row["archive_url"],headers={"User-Agent":"Mozilla/5.0 (compatible; research archive source verification)"})
        with build_opener(SafeArchivedRedirect()).open(req,timeout=12) as res:
            body=res.read()
        if sha256(body).hexdigest()!=row["source_sha256"]:
            return {**info,"result":"saved_body_digest_mismatch"}
        source=body.decode("utf-8","replace")
        tree=html.fromstring(body,parser=html.HTMLParser(encoding="utf-8"))
        exact_routes=[link for link in tree.xpath('//link[@rel="canonical"]/@href') if project_url(link)==project_url(row["original_url"])]
        ids=set(int(n) for klass in tree.xpath("//body/@class") for n in re.findall(r"\bProject(\d+)_cxt\b",klass))
        vars_found=sorted(set(re.findall(r"window\.([a-zA-Z_$][a-zA-Z_$\d]{3,48})\s*=",source)))
        scripts={}
        for node in tree.xpath('//script[@type="application/json" or @type="application/ld+json"]'):
            label=node.get("id") or node.get("type")
            scripts[label]=scripts.get(label,0)+1
        keys={key:len(re.findall(pattern,source,re.I)) for key,pattern in {
            "launched_at":"launched_at","launchedAt":"launchedAt","date_start":"date_start",
            "startDate":"startDate","project_id":"project_id","projectId":"projectId",
            "entity":"__typename","slug":"slug","projectState":"projectState"}.items()}
        return {**info,"result":"exact_body_digest","same_canonical_route":bool(exact_routes),
                "body_class_native_ids":sorted(ids),"public_state_vars":vars_found[:50],
                "data_script_counts":scripts,"raw_launch_marker_counts":keys}
    except (OSError,ValueError) as error:
        return {**info,"result":"read_error","observed_error":str(error)}
with ThreadPoolExecutor(max_workers=10) as pool:
    findings=list(pool.map(probe,sample))
(work/"recent-identity-layout-probe.json").write_text(json.dumps({
    "candidate_rows":len(rows),"sample_method":"Fixed random seed; previously read canonical archive pages without a valid pair of native ID and launch date.",
    "sample_size":len(findings),"findings":findings},ensure_ascii=False,indent=2)+"\n")
print({k:sum(r["result"]==k for r in findings) for k in ("exact_body_digest","saved_body_digest_mismatch","read_error")})
