"""Preserve comparative archive receipts without saving live page content."""
import base64,gzip,json
from collections import Counter
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit
p=Path(__file__).parent
records={}
for name in "planeta older-index startman-index".split():
    f=p/name
    records[name]=[json.loads(x.read_text()) for x in sorted(f.glob("*.json"))]
status=Counter()
for f in sorted(p.glob("body*.ndjson")):
    for line in f.open():
        if not line.endswith("\n"):
            continue
        r=json.loads(line)
        s=r["transport"]
        if s=="response" and not r.get("heading") and not r.get("meta",{}).get("og:title"):
            s="unnamed_shell_or_interstitial"
        status[(f.name,s)]+=1
candidate=[json.loads(l) for l in (p/"tracker-pending.ndjson").open()]
seen=[json.loads(l) for l in (p/"tracker-cards-v2.ndjson").open() if l.endswith("\n")]
assert len(candidate)==1516 and len({urlsplit(r["url"]).path for r in candidate})==1516
(p/"source-audit.json").write_text(json.dumps({"index":records,"direct_planeta_warc_sample":[[*k,v] for k,v in sorted(status.items())],
 "tracker_recovery_candidates":len(candidate),"tracker_cards_sampled":len(seen),
 "planeta_platform_links_in_sample":sum(bool(r.get("campaign_links")) for r in seen),
 "boomstarter_platform_links_in_sample":sum(bool(r.get("other_campaign_host_count")) for r in seen),
 "tracker_sample_sha256":sha256((p/"tracker-cards-v2.ndjson").read_bytes()).hexdigest()},ensure_ascii=False,indent=2)+"\n")
for start in range(0,len(candidate),380):
    part=candidate[start:start+380]
    (p/f"tracker-queue-{start:04d}.ndjson.gz.b64").write_bytes(base64.b64encode(gzip.compress(
        "".join(json.dumps(r,separators=(",",":"))+"\n" for r in part).encode(),mtime=0))+b"\n")
d=json.loads((p/"planeta-audit.json").read_text())
d["reviewed"]=d["new_reviewed"]
d["archival_source_ref"]="source-audit.json"
(p/"merge-audit.json").write_text(json.dumps(d,ensure_ascii=False,indent=2)+"\n")
