"""Choose materially different archived copies only when a read card lacks creator text."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import re

def run(index, earliest, output, sources):
    originals={int(m[1]):r for r in json.loads(earliest.read_text())[1:]
               if (m:=re.fullmatch(r"ru,thestartman\)/project/(\d+)",r[0]))}
    captures=defaultdict(list)
    for r in json.loads(index.read_text())[1:]:
        if m:=re.fullmatch(r"ru,thestartman\)/project/(\d+)",r[0]):
            captures[int(m[1])].append(r)
    incomplete={}
    for source in sources:
        for line in source.open():
            try:
                row=json.loads(line)
            except json.JSONDecodeError:
                continue
            if len(row.get("pitch") or "")<36:
                incomplete[row["tracker_id"]]=row["archive_capture"]
            else:
                incomplete.pop(row["tracker_id"],None)
    alternate=[]
    for ident,prior in incomplete.items():
        initial=originals[ident]
        newer=[r for r in captures[ident] if r[1]>prior and r[5]!=initial[5]]
        if newer:
            alternate.append(max(newer,key=lambda r:r[1]))
    cols=["urlkey","timestamp","original","mimetype","statuscode","digest","length"]
    output.write_text(json.dumps([cols,*alternate],ensure_ascii=False)+"\n")
    print("New source captures selected:",len(alternate))

if __name__=="__main__":
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument("index",type=Path);args.add_argument("earliest",type=Path);args.add_argument("output",type=Path)
    args.add_argument("ledgers",nargs="+",type=Path)
    p=args.parse_args()
    run(p.index,p.earliest,p.output,p.ledgers)
