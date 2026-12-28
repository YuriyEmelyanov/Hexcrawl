"""Reconcile parallel archive waves by Ulule's native project key."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit

folder=Path(sys.argv[1])
sources=[folder/"ulule-pilot",folder/"ulule-extra"]
if (folder/"ulule-modern/ulule-public-replay-audit.json").exists():
    sources.append(folder/"ulule-modern")
witnesses=defaultdict(set)
resolution=defaultdict(list)
failures=[]
stats=Counter()
prefixes=("ulule-original-scope-attempts","ulule-confirmed-expense-decisions","ulule-original-scope-holds")
for source in sources:
    audit=json.loads((source/"ulule-public-replay-audit.json").read_text())
    stats.update(audit["outcomes"])
    for row in map(json.loads,(source/(prefixes[0]+".ndjson")).open()):
        if not row.get("error"):
            witnesses[int(row["native_id"])].add((urlsplit(row["canonical_url"]).path.strip("/").casefold(),row["launch_utc"]))
    for row in map(json.loads,(source/(prefixes[1]+".ndjson")).open()):
        resolution[int(row["native_id"])].append(row)
    failures.extend(map(json.loads,(source/(prefixes[2]+".ndjson")).open()))
decisions=[]
for native,rows in sorted(resolution.items()):
    rule_set={r["rule"] for r in rows}
    if len(witnesses[native])!=1 or len(rule_set)!=1:
        failures.append({**rows[0],"reason":"conflicting_archived_scope_or_native_identity"})
        continue
    if native==8415:
        row=rows[0]
        row.update(rule="ulule_original_photography_field_project",
                   scope_evidence={"declared_output":"Documentary portrait series of communities in northeast India",
                                   "original_production_equipment":"Portable photographic booth and local transport",
                                   "reward":"Invitation to the final photo exhibition"})
    decisions.append(rows[0])

resolved={r["native_id"] for r in decisions}
with (folder/(prefixes[1]+".ndjson")).open("w") as stream:
    for row in decisions:
        print(json.dumps(row,ensure_ascii=False),file=stream)
with (folder/(prefixes[2]+".ndjson")).open("w") as stream:
    for row in failures:
        if not str(row.get("native_id","")).isdigit() or int(row["native_id"]) not in resolved:
            print(json.dumps(row,ensure_ascii=False),file=stream)
for label in ("ulule-joined-public-cursor",prefixes[0]):
    if label==prefixes[0]:
        body=b"".join((source/(label+".ndjson")).read_bytes() for source in sources)
    else:
        body=(folder/(label+".ndjson")).read_bytes()
    (folder/(label+".ndjson.gz")).write_bytes(gzip.compress(body,mtime=0))
inventory=json.loads((folder/"ulule-public-index-audit.json").read_text())
audit={"candidate_rows":inventory["archive_joined_routes"],"attempt_outcomes":stats,
       "distinct_verified_native":len(witnesses),"accepted":len(decisions),
       "source_index":"ulule-public-index-audit.json","source_cursor":"ulule-joined-public-cursor.ndjson.gz",
       "attempt_source":"ulule-original-scope-attempts.ndjson.gz"}
(folder/"ulule-public-replay-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(audit,flush=True)
