"""Write direct primary-source scope decisions for confirmed cases."""
import json
from pathlib import Path
import sys


def main():
    directory = Path(sys.argv[1])
    cases = json.loads((directory / "manual-cases.json").read_text())
    with (directory / "full-source.ndjson").open() as source, (
        directory / "ulule-manual-source-decisions.ndjson"
    ).open("w") as out:
        for line in source:
            row = json.loads(line)
            case = cases.get(str(row["native_id"]))
            if not case or row.get("status") != "retrieved":
                continue
            assert row["source_url"] == case["scope_source"]
            del row["campaign_description"], row["campaign_uses"]
            decision = {key: value for key, value in case.items() if key != "source_fields"}
            print(json.dumps(dict(row, status="excluded_explicit_non_target_offer", **decision),
                             ensure_ascii=False), file=out)


if __name__ == "__main__":
    main()
