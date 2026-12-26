"""Preserve checked dispositions from the archival pitch review."""
from pathlib import Path
import json

root = Path(__file__).parent
manual = {}
for reason, numbers in json.loads((root / "ks-manual-groups.json").read_text()).items():
    for number in numbers:
        if number in manual:
            raise ValueError(f"Repeated adjudication at row {number}")
        manual[number] = reason

# Specific manual validation of the rule results. Part numbers are positions
# in the reproducible output of bulk_offers.py for the pinned baseline.
holds = {
    5: "Mixed film and publication; the publication format needs confirmation.",
    44: "Miniature or model scope may overlap with tabletop accessories.",
    56: "Near-identical creator offer and pitch at position 69, identity and edition need verification.",
    66: "Designer figure offer may need creator details on intended use.",
    67: "Description mentions dart game audience and mixed items; confirm offer independently.",
    69: "Near-identical creator offer and pitch at position 56, identity and edition need verification.",
    70: "General 3D modelling tool could have a map-specific application; need explicit offer details.",
    77: "The Roblox workflow suggests a video game utility but specific tools and intended use require corroboration.",
    79: "Mixed documentary and clothing deliverables. Check reward scope and separate launch identity.",
}
different_scope = {
    8: "Physical tamper for a smoothie blender",
    15: "Blender animation course and demo reel",
    38: "Collaboration tool for student filmmakers",
    45: "Comedy audio recording of prior TV segments",
    46: "Film news website",
    52: "Book about makers of espresso machines",
    63: "Twitter widget",
    75: "Burning Man in-person arts installation and camp",
    76: "Dark comedy screen production; vacuum cleaner is part of the plot",
}

def save(path, items):
    with path.open("w") as out:
        for row in items:
            print(json.dumps(row, ensure_ascii=True),file=out)

manual_accepted = []
manual_held = []
for number, line in enumerate((root / "ks-sample.ndjson").open(), 1):
    row = json.loads(line)
    if number in manual:
        row.update(status="excluded_explicit_non_target_offer",rule=manual[number])
        manual_accepted.append(row)
    else:
        row.update(status="withheld",reason="Definite funded format, regional rules or independent launch identity requires more than the archived preview.")
        manual_held.append(row)
save(root / "kickstarter-manual-decisions.ndjson",manual_accepted)
save(root / "kickstarter-manual-holds.ndjson",manual_held)
for prefix, platform in [("KS", "kickstarter"), ("UL", "ulule")]:
    flags = holds if prefix == "KS" else {}
    overrides = different_scope if prefix == "KS" else {}
    known_ids = {row["native_id"] for row in manual_accepted+manual_held} if prefix == "KS" else set()
    accepted, unresolved = [], []
    for pos,line in enumerate((root / (prefix+"-provisional.ndjson")).open(),1):
        row=json.loads(line)
        if row["native_id"] in known_ids:
            continue
        if pos in flags:
            row.update(status="withheld",reason=flags[pos])
            unresolved.append(row)
        else:
            if pos in overrides:
                row.update(rule="Explicit preview, manually validated: "+overrides[pos])
            accepted.append(row)
    save(root / (platform+"-bulk-decisions.ndjson"),accepted)
    if unresolved:
        save(root / (platform+"-bulk-holds.ndjson"),unresolved)
