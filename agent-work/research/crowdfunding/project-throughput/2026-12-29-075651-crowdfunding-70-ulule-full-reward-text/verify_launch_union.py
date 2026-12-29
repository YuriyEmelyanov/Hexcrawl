"""Reconcile all separately saved stages of this research launch."""
from hashlib import sha256
import json
from pathlib import Path
from collections import Counter

root=Path(__file__).parent
before=543223
known=781540
parts=[
 ("batch92","2026-12-29-073233-crowdfunding-70-retained","Ulule"),
 ("batch93","2026-12-29-074219-crowdfunding-70-boomstarter-retained-originals","Boomstarter"),
 ("batch94","2026-12-29-074457-crowdfunding-70-kickstarter-exact-scope","Kickstarter"),
 ("batch95","2026-12-29-074805-crowdfunding-70-ulule-original-reward-functions","Ulule"),
 ("batch96","2026-12-29-075509-crowdfunding-70-kickstarter-shadowdark-published","Kickstarter"),
 ("batch97",".","Ulule"),
]
seen=set()
audit=[]
read=lambda p:json.loads(p.read_text())
for stage,ref,platform in parts:
    p=root.parent/stage
    f=p/"credited-ids.json"
    values={(platform,int(i)) for i in read(f)}
    assert len(values)==read(p/"merge-audit.json")["reviewed"]
    assert values.isdisjoint(seen)
    seen.update(values)
    audit.append({"ref":f"../{ref}/credited-ids.json" if ref!="." else "credited-ids.json",
                  "platform":platform,"count":len(values),"sha256":sha256(f.read_bytes()).hexdigest()})
counts=Counter(platform for platform,_ in seen)
proof={"known_unique":known,"reviewed_before":before,"reviewed_after":before+len(seen),"new_unique":len(seen),
       "by_platform":dict(counts),"previous_stage_prefix":before+sum(row["count"] for row in audit[:-1]),
       "reaches_70":10*(before+len(seen))>=7*known,"minimum_reviewed":(7*known+9)//10,"cross_stage_overlap":0,
       "parts":audit}
assert proof["previous_stage_prefix"]==543502
(root/"launch-union-audit.json").write_text(json.dumps(proof,indent=2)+"\n")
print(proof["reviewed_after"],proof["new_unique"],proof["by_platform"],proof["reaches_70"])
