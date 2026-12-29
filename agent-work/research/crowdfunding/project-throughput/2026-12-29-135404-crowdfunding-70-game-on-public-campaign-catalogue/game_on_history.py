"""Reconcile published Game On Tabletop counts against native launch decisions."""
import base64
from collections import defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path

root=Path(__file__).parent
records=json.loads((root/"history-source.json").read_bytes())+json.loads((root/"history-more.json").read_bytes())
prior=defaultdict(list)
processed=0
for ref,sha,encoding,content in records:
    if ref.endswith("manifest.json") or ref.endswith("launch-summary.json"):
        continue
    raw=gzip.decompress(base64.b64decode(content)).decode() if encoding=="base64" else content
    try:
        rows=json.loads(raw)
    except json.JSONDecodeError:
        rows=[json.loads(line) for line in raw.splitlines() if line.strip()]
    if ref.startswith("crowdrepublic"):
        rows=[r for r in rows if r.get("v","").startswith(("E:","H:"))]
    for r in rows:
        if r.get("platform","Game On Tabletop")!="Game On Tabletop":
            continue
        i=int(r.get("native_id") or r["id"])
        when=datetime.fromisoformat(r.get("launch_utc") or r.get("launch_at") or r["start"]).isoformat()
        prior[i].append({"ref":ref,"blob_sha":sha,"launch_utc":when,"source_url":r.get("canonical_url") or r.get("project_url") or r.get("source") or r.get("canonical_source") or r.get("native_campaign_url")})
for i in [291,372]:
    proof=json.loads((root/"historic-two.json").read_text())[str(i)]
    assert i not in prior
    prior[i].append(proof)
duplicates={i:recs for i,recs in prior.items() if len(recs)>1}
assert len(prior)==40 and sum(map(len,prior.values()))==44
assert set(duplicates)=={259,299,327,388}
assert all(len({r["launch_utc"] for r in a})==1 for a in duplicates.values())
data=dict(before_reviewed=44,after_reviewed=40,removed_duplicate_credits=4,
          raw_credit_refs=dict(prior),duplicate_credit_refs=dict(duplicates),
          historical_cumulative_source="agent-work/research/crowdfunding/project-throughput/2026-12-26-235433-crowdfunding-65/summary.json")
(root/"history-audit.json").write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
print(len(prior),list(duplicates))
