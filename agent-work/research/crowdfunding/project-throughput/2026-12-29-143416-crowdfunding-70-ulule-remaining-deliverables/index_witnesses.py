"""Resolve human-reviewed authored field pointers to exact witness strings."""
import csv
import json
from pathlib import Path

root=Path(__file__).parent
before=root.parent
selected={}
for path in [before/"batch97/reward-captures.ndjson", before/"batch98/reward-captures.ndjson"]:
    for line in path.open():
        row=json.loads(line)
        selected[row["native_id"]]=row

def witness(row, pointer):
    i=int(pointer[1:]) if len(pointer)>1 else None
    if pointer=="T":
        return row["title"]
    if pointer=="P":
        return row["pitch"]
    if pointer[0]=="F":
        return row["fields"]["description_funding"]["paragraphs"][i]
    if pointer[0]=="D":
        return row["fields"]["description"]["paragraphs"][i]
    if pointer[0]=="R":
        return [s for reward in row["reward_details"] for s in reward["titles"]][i]
    if pointer[0]=="B":
        return [s for reward in row["reward_details"] for s in reward["paragraphs"]][i]
    raise ValueError(pointer)

with (root/"manual-evidence.tsv").open("w") as out:
    writer=csv.writer(out,delimiter="\t",lineterminator="\n")
    for row in csv.reader((root/"manual-index.tsv").open(),delimiter="\t"):
        native_id,rule,subject,proof=row
        campaign=selected[int(native_id)]
        clean=lambda text:" ".join(text.split())
        writer.writerow((native_id,rule,clean(witness(campaign,subject))[:190],clean(witness(campaign,proof))[:190]))
