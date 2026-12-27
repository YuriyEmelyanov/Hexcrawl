"""Write direct primary-source scope decisions for confirmed cases."""
import json
from pathlib import Path
import sys


def main():
    directory = Path(sys.argv[1])
    cases = json.loads((directory / "manual-cases.json").read_text())
    with (directory / "ulule-manual-source-decisions.ndjson").open("w") as out:
        for path in (directory / "ulule-held-source.ndjson", directory / "ulule-expanded-source.ndjson"):
            for line in path.open():
                row = json.loads(line)
                case = cases.get(str(row["native_id"]))
                if not case or row.get("status") != "retrieved":
                    continue
                assert row["source_url"] == case["scope_source"]
                del row["campaign_description"], row["campaign_uses"]
                print(json.dumps(dict(row, status="excluded_explicit_non_target_offer", **{
                    k: v for k, v in case.items() if k != "source_fields"
                }), ensure_ascii=False), file=out)


if __name__ == "__main__":
    main()
