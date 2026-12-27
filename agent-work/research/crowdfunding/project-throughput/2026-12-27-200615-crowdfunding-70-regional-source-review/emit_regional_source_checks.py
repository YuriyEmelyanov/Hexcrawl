"""Preserve original archive identities and precisely documented campaign dispositions."""
import json
from pathlib import Path
import sys

directory, source = map(Path, sys.argv[1:])
materials = json.loads((directory / "material-checks.json").read_text())
rows = json.loads(source.read_text())
assert len({r["native_id"] for r in rows}) == len(rows) == 19
keys = ("native_id", "title", "canonical_url", "launch_utc", "source_url", "source_locator")
with (directory/"kickstarter-original-regional-source-decisions.ndjson").open("w") as out, (
    directory/"kickstarter-original-regional-source-holds.ndjson"
).open("w") as held:
    for row in rows:
        native = str(row["native_id"])
        out_row = {key:row[key] for key in keys}
        out_row["platform"] = "Kickstarter"
        resolved = materials["exact_decisions"].get(native)
        if resolved:
            out_row.update(resolved,status="excluded_explicit_non_target_offer")
            print(json.dumps(out_row,ensure_ascii=False),file=out)
            continue
        evidence = materials["checked_holds"].get(native)
        if evidence:
            out_row.update(evidence)
        else:
            out_row["next"]="Use prior original-text locator and substantiate exact regional scope from additional primary evidence."
        out_row["status"] = "hold_regional_scope_unresolved"
        print(json.dumps(out_row,ensure_ascii=False),file=held)
