"""Resolve creator-offer matches, with overrides and conservative holds."""
import json
from pathlib import Path
directory = Path(__file__).parent
ks_overrides = {
    2: "Motion picture about a food truck business",
    11: "Animated horror comedy pilot",
    22: "Musical short film in post-production",
    28: "Mobile Iraqi food and art installation at a museum",
    34: "Documentary of an independent rock band's album recording",
    37: "Official music video for a previously crowdfunded album",
    40: "Art installation in support of an autobiography",
    58: "Food preparation, storage and serving equipment",
}
for code, held, overrides in [
    ("ks", {60: "Mixed offer. The other project component was not substantiated.",
            64: "The short form does not establish whether the offer is studio work or a filmed production."}, ks_overrides),
    ("ul", {26: "Same normalized title as row 27. Identity not resolved.",
            27: "Same normalized title as row 26. Identity not resolved."}, {}),
]:
    platform = "kickstarter" if code == "ks" else "ulule"
    with (directory / f"{platform}-decisions.ndjson").open("w") as decision, (directory / f"{platform}-holds.ndjson").open("w") as holds:
        for index, line in enumerate((directory / f"{code}-auto.ndjson").open(), 1):
            row = json.loads(line)
            if index in held:
                row["status"] = "withheld"
                row["reason"] = held[index]
                print(json.dumps(row, ensure_ascii=False), file=holds)
                continue
            row["rule"] = overrides.get(index, row.get("rule") or row.get("selector_reason"))
            row["status"] = "exclude_out_of_scope" if code == "ks" else "excluded_explicit_non_target_offer"
            print(json.dumps(row, ensure_ascii=False), file=decision)
