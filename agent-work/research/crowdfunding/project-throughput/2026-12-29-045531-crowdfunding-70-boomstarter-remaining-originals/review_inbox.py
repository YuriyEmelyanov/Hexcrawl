"""List concise original evidence for manual scope adjudication."""
import json
from pathlib import Path
import re
from creator_witness import ALIAS
from story_witness import FUNDS

root=Path(__file__).parent
before=set(json.loads((root/"credited-ids.json").read_text()))
manual=root/"manual.tsv"
known={int(l.split("\t",1)[0]) for l in manual.read_text().splitlines()} if manual.is_file() else set()
records={}
for file in ("retained-first-pass.ndjson","primary-bulk-snapshot.ndjson"):
    path=root/file
    if not path.is_file():
        continue
    for line in path.read_text().splitlines():
        try:
            row=json.loads(line)
        except json.JSONDecodeError:
            continue
        if row.get("status")=="ready_to_review":
            records[row["native_id"]]=row
for native,row in sorted(records.items()):
    combined=row["title"]+" "+row["pitch"]+" "+row["story"]
    if native in before|known or ALIAS.search(combined):
        continue
    pieces=[]
    for paragraph in row.get("paragraphs",[]):
        if (match:=FUNDS.search(paragraph)) and len(paragraph)>50:
            pieces.append(paragraph[max(0,match.start()-8):match.end()+118])
    excerpt=pieces[0] if pieces else " ".join(row.get("paragraphs",[])[:4])[:135]
    print(native,row["title"][:74].replace("\t"," "),row["pitch"][:86].replace("\t"," "),excerpt.replace("\t"," "),sep="\t")
