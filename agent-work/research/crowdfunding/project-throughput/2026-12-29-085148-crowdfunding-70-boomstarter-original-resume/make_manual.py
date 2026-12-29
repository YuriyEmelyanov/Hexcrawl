"""Bind each manual scope ruling to a literal first-party witness."""
import csv
import json
from pathlib import Path

root = Path(__file__).parent
records = {r["native_id"]: r for line in (root / "retained-first-pass.ndjson").open()
           if (r := json.loads(line))}
with (root / "manual.tsv").open("w") as handle:
    writer = csv.writer(handle, delimiter="\t", lineterminator="\n")
    for native, scope, witness in csv.reader((root / "manual-scope.tsv").open(), delimiter="\t"):
        source = records[int(native)]
        exact = next((witness for field in (source["title"], source["pitch"], source["story"])
                      if witness.casefold() in field.casefold()), None)
        if exact is None:
            raise ValueError(f"{native}: witness missing from archived source")
        writer.writerow((native, scope, exact, source["archive_url"]))
