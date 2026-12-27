"""Write native project decisions from the pinned ordering and adjudication files."""
import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    stage = args.folder
    for short,platform in (("ks","kickstarter"),("ul","ulule")):
        groups=json.loads((stage/f"{short}-groups.json").read_text())
        rulings={}
        for rule, numbers in groups.items():
            for n in numbers:
                if n in rulings:
                    raise ValueError(f"{platform} occurrence {n} has multiple verdicts")
                rulings[n]=rule
        records=[json.loads(line) for line in (stage/f"{short}-sample.ndjson").open()]
        if any(not 1<=n<=len(records) for n in rulings):
            raise ValueError("A verdict points outside the selected original pitches")
        with (stage/f"{platform}-decisions.ndjson").open("w") as out, (stage/f"{platform}-holds.ndjson").open("w") as held:
            for n,row in enumerate(records,1):
                if n in rulings:
                    print(json.dumps({**row,"rule":rulings[n],"status":"excluded_explicit_non_target_offer"},ensure_ascii=False),file=out)
                else:
                    print(json.dumps({**row,"status":"withheld","reason":"Original title or pitch leaves the actual offer, content scope, or campaign identity ambiguous."},ensure_ascii=False),file=held)


if __name__=="__main__":
    main()
