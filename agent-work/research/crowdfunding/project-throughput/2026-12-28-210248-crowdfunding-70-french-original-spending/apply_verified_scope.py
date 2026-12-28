"""Replace a coarse original decision with the more precise author-verified exclusion."""
from pathlib import Path
import json
import sys

folder=Path(sys.argv[1])
scope=json.loads((folder/"regional-review.json").read_text())
manual={row["native_id"]:row for row in scope if row["disposition"]=="excluded"}
source=folder/"kickstarter-bulk-decisions.ndjson"
rows=[json.loads(line) for line in source.open()]
for row in rows:
    confirmed=manual.get(row["native_id"])
    if confirmed:
        auto_rule=row["rule"]
        row["rule"]=confirmed["rule"]
        row["scope_evidence"]={"basis":confirmed["basis"],
                               "primary_developer":confirmed["primary_developer"],
                               "original_campaign_faq":confirmed["original_campaign_faq"],
                               "superseded_rule":auto_rule}
with source.open("w") as stream:
    for row in rows:
        print(json.dumps(row,ensure_ascii=False),file=stream)
