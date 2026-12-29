"""Verify the union of campaign credits published during this research launch."""
from hashlib import sha256
import json
from pathlib import Path

root=Path(__file__).parent
repo=root.parent
def load(path):
    return json.loads(path.read_text())
baseline=541727
known=781540
ulule_before=51531
stages=[
    ("batch86","2026-12-29-063053-crowdfunding-70-retained-ulule-funded-objects","Ulule"),
    ("batch87","2026-12-29-064158-crowdfunding-70-ulule-older-author-originals","Ulule"),
    ("batch88","2026-12-29-065013-crowdfunding-70-boomstarter-archive-remaining","Boomstarter"),
    ("batch89","2026-12-29-065157-crowdfunding-70-ulule-remaining-author-offers","Ulule"),
    ("batch90","2026-12-29-065905-crowdfunding-70-ulule-new-native-originals","Ulule"),
    ("batch91",".","Ulule"),
]
seen=set()
stage_audits=[]
past_ulule=set(load(repo/"batch73/population-credit-raw.json"))|set(load(repo/"batch86/prior-cohort-credits.json"))
assert len(past_ulule)==ulule_before-8
for batch,locator,platform in stages:
    part=repo/batch
    path=part/"credited-ids.json"
    values=load(path)
    keys={(platform,int(native)) for native in values}
    assert len(keys)==len(values)==load(part/"merge-audit.json")["reviewed"]
    assert seen.isdisjoint(keys)
    if platform=="Ulule":
        assert past_ulule.isdisjoint(values)
    else:
        audit=load(part/"run-union-audit.json")
        assert audit["overlap_between_published_batches"]==0
        assert audit["ending_boomstarter_credit"]==7699
    seen.update(keys)
    stage_audits.append({"stage_ref":locator,"platform":platform,"unique":len(keys),"credit_sha256":sha256(path.read_bytes()).hexdigest()})
total=baseline+len(seen)
target=(7*known+9)//10
counts={platform:sum(p==platform for p,_ in seen) for platform in sorted({p for p,_ in seen})}
assert load(root/"verification.json")["total_after"]==total
out={"by_stage":stage_audits,"exact_new":len(seen),"before":baseline,"after":total,
     "known":known,"strict_project_target":target,"remaining":max(0,target-total),
     "progress_by_platform":counts,"cross_stage_overlap":0,
     "lower_display_percentage":f"{(10000000*total//known)/100000:.5f}"}
(root/"launch-union-audit.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
print(out["exact_new"],out["after"],out["remaining"])
