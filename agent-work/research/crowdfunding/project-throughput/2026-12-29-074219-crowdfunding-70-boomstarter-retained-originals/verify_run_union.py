"""Reconcile Boomstarter credits across all three published cohorts."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("prefix",type=Path)
parser.add_argument("--prior-platform-reviewed",type=int,required=True)
parser.add_argument("--known-total",type=int,required=True)
parser.add_argument("--prior-total-reviewed",type=int,required=True)
args=parser.parse_args()
root=args.prefix
def load(path):
    return json.loads(path.read_text())
baseline=set(load(root/"batch77"/"credit-ids.json"))|set(load(root/"batch77"/"credited-ids.json"))
assert len(baseline)==args.prior_platform_reviewed
result=set(baseline)
parts=[]
refs=[
    ("batch79","2026-12-29-043007-crowdfunding-70-boomstarter-creator-categories"),
    ("batch80","2026-12-29-045531-crowdfunding-70-boomstarter-remaining-originals"),
    ("batch81","2026-12-29-050743-crowdfunding-70-boomstarter-late-originals"),
    ("batch82","2026-12-29-053017-crowdfunding-70-boomstarter-archive-final-bulk"),
    ("batch83","2026-12-29-053948-crowdfunding-70-boomstarter-archive-resume"),
    ("batch88","2026-12-29-065013-crowdfunding-70-boomstarter-archive-remaining"),
    ("batch93","."),
]
for local,ref in refs:
    part=root/local
    path=part/"credited-ids.json"
    values=load(path)
    ids=set(values)
    stage_count=load(part/"merge-audit.json")["reviewed"]
    assert len(ids)==len(values)==stage_count
    assert not result & ids
    result.update(ids)
    parts.append({"source_credit_file":f"../{ref}/credited-ids.json" if ref!="." else "credited-ids.json",
                  "unique_ids":len(ids),"sha256":sha256(path.read_bytes()).hexdigest()})
increment=len(result)-len(baseline)
whole=args.prior_total_reviewed+increment
target=(7*args.known_total+9)//10
out={"stages":parts,"baseline_exact_boomstarter_credit":len(baseline),"new_unique_boomstarter_credit":increment,
     "ending_boomstarter_credit":len(result),"overlap_between_published_batches":0,
     "overall_before":args.prior_total_reviewed,"overall_after":whole,"known_launches":args.known_total,
     "required_for_seventy_percent":target,"remaining":max(0,target-whole),"integer_check":10*whole>=7*args.known_total}
(root/"batch93"/"run-union-audit.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
print(out["new_unique_boomstarter_credit"],out["overall_after"],out["remaining"])
