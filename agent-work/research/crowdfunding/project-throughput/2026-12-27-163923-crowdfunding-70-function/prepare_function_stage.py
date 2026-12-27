"""Preserve checked product determinations and conflicting evidence."""
import json
from pathlib import Path
import sys
out=Path(sys.argv[1])
doubt = {
  547504465: "Mats and themed accessories have insufficient use information to rule out game material.",
  804136448: "Observed materials and purpose leave the product's marketed function unclear.",
  2063997975: "Title and offer refer to a fitting masterclass and boutique, not a clothing reward. Reassess explicit rewards.",
  1647756997: "The archived pitch offers a commercial-use license. Verify that no related RPG assets are offered under the Dragonborns name."
}
decisions, holds = [], list(map(json.loads,(out/"functional-scope-holds.ndjson").open()))
for row in map(json.loads,(out/"functional-candidates.ndjson").open()):
    if row["native_id"] in doubt:
        holds.append(dict(row,status="hold_insufficient_scope",reason=doubt[row["native_id"]]))
    else:
        decisions.append(row)
for name,rows in [("kickstarter-feature-use-decisions",decisions),("functional-audit-holds",holds)]:
    (out/(name+".ndjson")).write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
report=json.loads((out/"ulule-regional-scope.json").read_text())
report.update(kickstarter_guarded=len(holds),quality_exceptions=doubt)
(out/"material-checks.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
