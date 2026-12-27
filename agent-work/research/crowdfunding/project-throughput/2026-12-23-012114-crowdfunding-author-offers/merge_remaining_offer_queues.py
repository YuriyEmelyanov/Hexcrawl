"""Measure the joint unreviewed Kickstarter source queue by exact native ID."""
from collections import Counter
import hashlib
import json
from pathlib import Path

root=Path(__file__).parent
before=set(json.loads((root/"r5-throughput-exact-known-for-next.json").read_text()))
throughput_now=set(json.loads((root/"0056-this-run-native-keys.json").read_text()))
known=before|throughput_now
old={}
for line in (root/"r5-kickstarter-next-cache-keys.jsonl").open(encoding="utf-8"):
    year,nid,source,num,member,group,_=json.loads(line)
    if nid not in known:
        old[nid]=(year,nid,source,num,member,group)
wood={}
for f in ("r6-master-all-ranked.json","r6-master-thematic.json"):
    for r in json.loads((root/f).read_text()):
        nid=r["native_id"]
        if nid not in known:
            wood[nid]=(r["launch_year"],nid,r["source_url"],r["source_locator"]["physical_line"],"MasterKickstarter.csv","Wood archive")
keys=old.keys()|wood.keys()
rows=[wood[nid] if nid in wood and nid not in old else old[nid] for nid in keys]
rows.sort()
count=lambda a: dict(sorted(Counter(x[0] for x in a).items()))
proofdict=dict(total_distinct_source_inputs=len(rows),priority_launch_years=[2010,2018],
        priority_source_inputs=sum(x[0]<=2018 for x in rows),old_cache_inputs=len(old),wood_inputs=len(wood),
        simultaneously_in_both_source_queues=len(old.keys() & wood.keys()),
        wood_new_to_prior_pool=len(wood.keys()-old.keys()),joint_by_utc_launch_year=count(rows),
        new_wood_by_launch_year=count(wood[k] for k in wood.keys()-old.keys()),
        first_early_source=rows[0],most_readable_sources=["Cached author blurbs from pinned Kickstarter exports and Bitmorse",
            "Independently pinned MasterKickstarter creator blurbs for 2010–2017, with launch conflicts and time-boundary uncertainty held"],
        next_action="Prioritize remaining date/ID corroborated 2010–2018 creator offers in the same scope. Use both author pitch versions if they help decide; keep original leads that require source corroboration separate.",
        native_overlay_sha256=hashlib.sha256(json.dumps(sorted(known),separators=(",",":")).encode()).hexdigest(),
        source_queue_checksum=hashlib.sha256(json.dumps(rows,ensure_ascii=False,separators=(",",":")).encode()).hexdigest(),
        notes="This is an inventory of unadjudicated input rows. The merged count deduplicates all counted decisions by native platform ID and retains unresolved author pitches for better evidence.")
(root/"r6-joint-next-queue-proof.json").write_text(json.dumps(proofdict,ensure_ascii=False))
print(json.dumps(proofdict,ensure_ascii=False))
