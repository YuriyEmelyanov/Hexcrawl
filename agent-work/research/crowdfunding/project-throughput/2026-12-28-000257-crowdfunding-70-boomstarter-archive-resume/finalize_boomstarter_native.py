"""Write checked native decisions with precise citations to the original page."""
import argparse
import json
from pathlib import Path


def main(folder):
    qa=json.loads((folder/"scope-qa.json").read_text())
    supplemental=folder/"supplemental-native-verdicts.ndjson"
    supplemental_rows=list(map(json.loads,supplemental.open())) if supplemental.exists() else []
    supplemental_native={r["native_id"] for r in supplemental_rows}
    with (folder/"boom-native-provisional.ndjson").open() as source, (
        folder/"boomstarter-native-decisions.ndjson").open("w") as out:
        for record in map(json.loads,source):
            native=str(record["native_id"])
            if record["native_id"] in supplemental_native or native in qa["manual_holds"] or record["rule"] in qa["held_rules"]:
                continue
            record.update(qa["method_corrections"].get(native,{}))
            record.pop("story",None)
            if record.get("original_description_witness"):
                record["original_description_witness"]=" ".join(record["original_description_witness"].split()[:16])
            print(json.dumps(record,ensure_ascii=False),file=out)
        for record in supplemental_rows:
            print(json.dumps(record,ensure_ascii=False),file=out)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder",type=Path)
    main(cli.parse_args().folder)
