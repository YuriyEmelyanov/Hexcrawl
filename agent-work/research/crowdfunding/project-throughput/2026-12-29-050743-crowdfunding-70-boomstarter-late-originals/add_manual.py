"""Insert verified central-purpose findings with their original campaign locators."""
import argparse
import json
from pathlib import Path

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("review",type=Path)
args=parser.parse_args()
root=Path(__file__).parent
records={}
for name in ("retained-first-pass.ndjson","primary-bulk-snapshot.ndjson"):
    capture=root/name
    if capture.is_file():
        for line in capture.read_text().splitlines():
            row=json.loads(line)
            if row["status"]=="ready_to_review":
                records[row["native_id"]]=row
manual=root/"manual.tsv"
items={line.split("\t",1)[0]:line for line in manual.read_text().splitlines()} if manual.is_file() else {}
for line in args.review.read_text().splitlines():
    native,label,scope=line.split("\t")
    source=records[int(native)]
    fields=[native,label,scope]
    if label!="hold":
        fields.append(source["canonical_url"])
    items[native]="\t".join(fields)
manual.write_text("\n".join(items.values())+"\n")
