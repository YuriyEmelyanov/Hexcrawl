"""Generate audited campaign verdicts and explicit holds from archived outputs."""
import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("platform", choices=("kickstarter", "ulule"))
parser.add_argument("sample", type=Path)
parser.add_argument("--format-holds", nargs="*", type=int)
args = parser.parse_args()
folder = Path(__file__).parent
kind = "manual" if args.format_holds is None else "explicit"
rulings = {}
if kind == "manual":
    cohorts = "ks" if args.platform == "kickstarter" else "ul"
    groups = json.loads((folder / f"{cohorts}-groups.json").read_text())
    for reason, numbers in groups.items():
        for number in numbers:
            if number in rulings:
                raise ValueError(f"Multiple verdicts on archived row {number}")
            rulings[number] = reason
extra = json.loads((folder / "extra-judgments.json").read_text()).get(args.platform, {})
with args.sample.open() as records, (folder / f"{args.platform}-{kind}-decisions.ndjson").open("w") as accepted, (folder / f"{args.platform}-{kind}-holds.ndjson").open("w") as held:
    for position, line in enumerate(records, 1):
        row = json.loads(line)
        verification = extra.get(str(position), {}) if kind == "manual" else {}
        if verification:
            row["verification"] = verification
        audited_exclusion = kind == "explicit" and position not in args.format_holds
        if verification.get("disposition") == "excluded":
            row["rule"] = verification["rule"]
            audited_exclusion = True
        if audited_exclusion or position in rulings:
            row.update(status="excluded_explicit_non_target_offer")
            if position in rulings:
                row["rule"] = rulings[position]
            output = accepted
        else:
            row.update(status="withheld", reason="Combined offer, delivery format, independent launch or thematic scope needs corroboration.")
            output = held
        print(json.dumps(row, ensure_ascii=False), file=output)
