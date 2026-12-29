import json
from pathlib import Path
p=Path(__file__).parent
before=Path("batch77")
roots=[79,80,81,82,83,88,93,99]
prior=set(json.loads((before/"credit-ids.json").read_text()))|set(json.loads((before/"credited-ids.json").read_text()))
for x in roots:
    ids=set(json.loads((Path(f"batch{x}")/"credited-ids.json").read_text()))
    assert not ids & prior
    prior |= ids
assert len(prior)==7787
current=set(json.loads((p/"credited-ids.json").read_text()))
assert not current & prior
assert len(current)==json.loads((p/"merge-audit.json").read_text())["reviewed"]
(p/"launch-union-audit.json").write_text(json.dumps({"prior_boomstarter":len(prior),"new_boomstarter":len(current),"overlap":0,"overall_before":544175,"overall_after":544175+len(current),"known_total":781540},indent=2)+"\n")
