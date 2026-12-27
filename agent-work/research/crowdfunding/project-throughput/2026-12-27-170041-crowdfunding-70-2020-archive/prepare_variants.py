"""Write an explicit launch-population adjustment and source continuation."""
import gzip
import json
from pathlib import Path
import sys
from collections import Counter

out=Path(sys.argv[1])
previous=Path(sys.argv[2])
stage=sys.argv[3]
summary=json.loads(previous.read_text())
audit=json.loads((out/"variant-source-audit.json").read_text())
meta=json.loads((out/"2020-03-12.json.meta.json").read_text())
meta["integrity"]="Exact HTTP range assembly. Gzip stream CRC verified when extracting every row."
meta["landing"]="https://webrobots.io/kickstarter-datasets/"
(out/"source-file.json").write_text(json.dumps(meta,indent=2)+"\n")
pops=[json.loads(l) for l in (out/"variant-population-provenance.ndjson").open()]
groups={"new":[r for r in pops if r["population_status"]=="new_exact_native_id_outside_published_union"],
        "overlap_unknown":[r for r in pops if r["population_status"]!="new_exact_native_id_outside_published_union"]}
population_refs={}
for label,rows in groups.items():
    refs=[]
    for i in range(0,len(rows),300):
        name=f"variant-population-{label}-{i:04d}.ndjson.gz"
        block="".join(json.dumps(r,ensure_ascii=True)+"\n" for r in rows[i:i+300])
        (out/name).write_bytes(gzip.compress(block.encode(),mtime=0))
        refs.append(stage+"/"+name)
    population_refs[label]=refs
admissible=Counter(int(r["year_reported"]) for r in groups["new"])
by_year={int(y):r["increase"] for y,r in audit["population_by_year"].items() if r["increase"]}
for y,n in admissible.items():
    assert by_year[y]==n
delta=audit["population_delta"]
assert delta==sum(by_year.values())
previous_floor=next(r["minimum_known"] for r in summary["platform_coverage"] if r["platform"]=="Kickstarter")
check={"snapshot":meta,"prior_population_ref":summary["project_throughput"]["known_unique_evidence_ref"],
       "per_year":audit["population_by_year"],"candidate_population_ledgers":population_refs,
       "geographic_scope":"Only Kickstarter native IDs with documented UTC launch dates 2010–2020 and observed original-project states.",
       "verified_delta":delta,"population_overlap_rule":"For 2010, 2011, 2012 and 2016, retain the stronger verified annual census until the deduplicated keyed union becomes larger. Other years use the reconciled native keyed union. Presence in the archive alone adds zero reviewed decisions."}
(out/"population-comparison.json").write_text(json.dumps(check,ensure_ascii=False,indent=2)+"\n")
if delta:
    update={"adjustment":delta,"platforms":{"Kickstarter":{"previous_minimum":previous_floor,
                  "new_minimum":previous_floor+delta,"by_launch_year":by_year}},
            "provenance_ref":stage+"/population-comparison.json"}
    (out/"population-update.json").write_text(json.dumps(update,indent=2)+"\n")
elif (out/"population-update.json").exists():
    (out/"population-update.json").unlink()

method={"method_audit":{"Kickstarter":"Reconcile preserved creator versions by native ID, canonical origin and launch UTC, screen supported text against the established exclusion rules and preserve potential mixed or regional cases outside the reviewed count."},
        "updates":{"Kickstarter":{"next":"Continue from the archived text variants and unresolved original identities. Check remaining regional candidates at an original publisher source and compare usable rows from the next early publisher archive.",
                                   "last_variant_source":stage+"/source-file.json","last_variant_audit":stage+"/variant-source-audit.json",
                                   "archive_probe_ref":"../2026-12-27-163923-crowdfunding-70-function/snapshot-samples.json"}}}
(out/"method.json").write_text(json.dumps(method,ensure_ascii=False,indent=2)+"\n")
