"""Validate all credited identities, references and final archive packs before saving."""
import base64
import gzip
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path

root=Path(__file__).parent
prior=set()
for stage,name in [(77,"credit-ids.json"),*((n,"credited-ids.json") for n in (77,79,80,81,82,83,88,93,99,102,108))]:
    ids=set(json.loads(Path(f"batch{stage}",name).read_text()))
    assert not prior & ids
    prior |= ids
assert len(prior)==7967
prior_holds=set(json.loads(Path("batch108/next-native-ids.json").read_text()))
success={x["native_id"] for x in map(json.loads,(root/"successful-native-join.ndjson").open())}
population={x["native_id"] for x in map(json.loads,(root/"new-population.ndjson").open())}
assert not population & (prior_holds|success|prior)
prior_holds.update(success|population)
below=set()
for path in Path("batch77/source").glob("*disjoint-below-goal-launches-*.ndjson.gz"):
    with gzip.open(path,"rt") as source:
        below.update(x["native_id"] for x in map(json.loads,source))
assert len(below)==7216 and not population & below and not success & below
assert len(prior-below)+len(success)<=2752
alias=set()
for row in (root/"alias-blocks.tsv").read_text().split("\n"):
    if row:
        cells=row.split("\t")
        alias.update([int(cells[0]),int(cells[2])])
decisions=[]
for p in sorted(root.glob("decisions-*.ndjson")):
    with p.open() as f:
        decisions.extend(map(json.loads,f))
seen={x["native_id"] for x in decisions}
assert len(seen)==len(decisions) and not seen & prior and not seen & alias and seen <= prior_holds
assert not population & alias
assert seen==set(json.loads((root/"credited-ids.json").read_text()))
next_ids=set(json.loads((root/"next-native-ids.json").read_text()))
assert next_ids==prior_holds-seen
assert not {x["platform"] for x in decisions}-{"Boomstarter"}
audit=json.loads((root/"archive-audit.json").read_text())
receipts=set()
for f,expected in audit["evidence_packs"].items():
    raw=base64.b64decode((root/f).read_bytes())
    unpacked=gzip.decompress(raw)
    assert sha256(raw).hexdigest()==expected["packed_sha256"]
    assert sha256(unpacked).hexdigest()==expected["ndjson_sha256"]
    rows=[json.loads(line) for line in unpacked.split(b"\n") if line]
    assert len(rows)==expected["rows"]
    if "-receipts-" in f:
        receipts.update((r["warc_target"],r["body_sha256"],r["capture_timestamp"],r["filename"],r["offset"],r["length"])
                        for r in rows if r["transport"]=="response")
for d in decisions:
    s=d["source"]
    assert (s["warc_target"],s["body_sha256"],s["capture_timestamp"],s["filename"],s["offset"],s["length"]) in receipts
for row in map(json.loads,(root/"new-population.ndjson").open()):
    assert (row["warc_target"],row["body_sha256"],row["capture_timestamp"],row["filename"],row["offset"],row["length"]) in receipts
assert audit["reviewed"]==len(seen)
before=544788
known=781540+len(population)
after=before+len(seen)
target=(7*known+9)//10
result={"boomstarter_prior_native_ids":len(prior),"new_native_ids":len(seen),"prior_overlap":0,
        "decisions_by_source":dict(Counter(d["source_type"] for d in decisions)),
        "alias_native_ids_remaining_held":len(alias),"scoped_retained_native_ids":len(next_ids),
        "global_previous":before,"global_after":after,"known_launches":known,"known_denominator_update":len(population),
        "target_required":target,"remaining":max(0,target-after),"target_reached":10*after>=7*known}
(root/"verification.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
print(result)
