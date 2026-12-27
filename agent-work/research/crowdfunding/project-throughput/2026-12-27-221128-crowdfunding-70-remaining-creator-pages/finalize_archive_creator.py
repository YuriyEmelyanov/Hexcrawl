"""Preserve publisher verdicts and unresolved archive-linked campaigns."""
from collections import Counter
import gzip
import json
from pathlib import Path
import sys

root=Path(sys.argv[1])
manual=json.loads((root/"review_examples.json").read_text())
legacy=json.loads((root/"historical-exact-holds.json").read_text())
credited=set(json.load(gzip.open(root/"legacy-credited-native.json.gz","rt")))
matches={r["native_id"]:r for r in map(json.loads,(root/"creator-format-matches.ndjson").open())}
unresolved={r["native_id"]:r for r in map(json.loads,(root/"creator-format-unresolved.ndjson").open())}
prior={r["native_id"]:r for r in map(json.loads,(root/"archive-candidate-originals.ndjson").open())}
pages={r["source_url"]:r for r in map(json.loads,(root/"creator-pages.ndjson").open())}
reported=set(matches)|set(unresolved)
for key in manual:
    n=int(key)
    if n not in reported and n not in credited and key not in legacy:
        unresolved[n]=prior[n]
rows={**unresolved,**matches}
accepted=[]
held=[]
for n,row in rows.items():
    change=manual.get(str(n))
    if change:
        for key in ("publisher_format_witness", "matched_name"):
            row.pop(key,None)
        row.update(change)
        if change["status"].startswith(("excluded","included")):
            row.pop("reason",None)
            accepted.append(row)
        else:
            held.append(row)
    elif n in matches:
        accepted.append(row)
    else:
        row["status"]="hold_unproved_publisher_scope"
        held.append(row)
for name,data in [("kickstarter-publisher-cursor-decisions.ndjson",accepted),
                  ("kickstarter-publisher-cursor-unresolved.ndjson",held)]:
    (root/name).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in data))
details={"automated_format_matches":len(matches),"candidate_decisions":len(accepted),"held":len(held),
         "per_rule":Counter(r["rule"] for r in accepted),"manual_public_source_checks":manual,
         "unresolved_corpus":"kickstarter-publisher-cursor-unresolved.ndjson.gz",
         "archive_link_index":"Prior checkpoint published index shards; inputs.json","prior_safeguard_total":len(credited)}
(root/"material-checks.json").write_text(json.dumps(details,indent=2,ensure_ascii=False)+"\n")
print(json.dumps(details["per_rule"]))
