"""Audit the new Ulule batch against the exact saved launch ledger."""
from pathlib import Path
import base64,gzip,json
p=Path(__file__).parent
before=p.parent/"batch100"
load=lambda x:json.loads(x.read_text())
holds=lambda x:dict(json.loads(gzip.decompress(base64.b64decode((x/"open-status.json.gz.b64").read_bytes()))))
new=load(p/"credited-ids.json")
prior=set(load(p/"prior-cohort-credits.json"))|set(load(p.parent/"batch73/population-credit-raw.json"))
assert len(prior)==53827 and not prior & set(new)
start=holds(before)
end=holds(p)
assert len(start)==len(new)+len(end) and set(start)==set(new)|set(end)
assert len(new)==len(set(new))==load(p/"merge-audit.json")["reviewed"]
assert not set(new)&{r["native_id"] for r in load(p/"regional-boundaries.json")}
count=544188+len(new)
(p/"launch-union-audit.json").write_text(json.dumps({"previous_total":544188,"new":len(new),"next_total":count,
 "known_total":781540,"prior_platform_credit":53835,"new_exact_credit_overlap":0,"threshold_reached":10*count>=7*781540},indent=2)+"\n")
