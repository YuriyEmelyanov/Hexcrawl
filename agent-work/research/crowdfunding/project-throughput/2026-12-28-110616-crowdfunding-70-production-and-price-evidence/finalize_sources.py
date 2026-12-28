"""Preserve original decision witness and hold any ambiguous launch identity."""
from collections import Counter, defaultdict
from pathlib import Path
import json
import re
import sys
import unicodedata

folder=Path(sys.argv[1])
retained=Path(sys.argv[2])
manual=json.loads((folder/"manual-platform-holds.json").read_text())
board=json.loads((folder/"regional-scope-notes.json").read_text())

def rows(path):
    with path.open() as stream:
        yield from map(json.loads,stream)

def write(name,data):
    with (folder/name).open("w") as stream:
        for record in data:
            print(json.dumps(record,ensure_ascii=False),file=stream)

def norm(text):
    return " ".join(re.sub(r"[^\w]+"," ",unicodedata.normalize("NFKC",text or "").casefold()).split())

papers=[]
for r in rows(retained):
    if (str(r["native_id"]) not in board):
        continue
    metadata={k:r[k] for k in ("native_id","platform","canonical_url","launch_utc","archive_url","title","source_sha256")}
    decision=board[str(r["native_id"])]
    papers.append({**metadata,**decision})
assert len(papers)==len(board)
(folder/"map-offer-evidence.json").write_text(json.dumps(papers,ensure_ascii=False,indent=2)+"\n")
write("regional-native-decisions.ndjson",({**r,"verdict":"confirmed","rule":"released_pathfinder_overland_procedure"} for r in papers if r["decision"]=="confirmed"))

by_key={}
for name in ("original-ulule-production-decisions.ndjson","primary/original-ulule-production-decisions.ndjson",
             "original-boomstarter-creator-decisions.ndjson"):
    for row in rows(folder/name):
        by_key.setdefault((row["platform"],str(row["native_id"])),row)
uses=defaultdict(set)
for key,row in by_key.items():
    label=norm(row["title"])
    if len(label)>9:
        uses[key[0],label].add(key[1])
for path in (
    Path("batch70/next49/boom-native-holds-full.ndjson"),
    Path("batch70/next50/boom-native-holds-full.ndjson"),
    Path("batch70/next12/ulule-restored-bodies.ndjson"),
    Path("batch70/next20/ulule-structured-rewards.ndjson"),
    Path("batch70/next22/ulule-structured-rewards.ndjson"),
):
    with path.open() as stream:
        for raw in map(json.loads,stream):
            if not raw.get("native_id") or not raw.get("title"):
                continue
            p="Boomstarter" if "boom-native" in path.name else "Ulule"
            k=p,norm(raw["title"])
            if k in uses:
                uses[k].add(str(raw["native_id"]))
holds=[]
accepted=defaultdict(list)
for key,row in by_key.items():
    reason=manual.get(key[0],{}).get(key[1])
    other=uses[key[0],norm(row["title"])]-{key[1]}
    if other and not reason:
        reason="same original title on a second native record; unresolved launch identity"
    if reason:
        holds.append({**{k:row[k] for k in ("platform","native_id","title","canonical_url")},"reason":reason,
                      "alias_candidate_ids":sorted(other)})
    else:
        accepted[key[0]].append(row)
write("other-platform-scope-holds.ndjson",holds)
for platform,k in [("Boomstarter","boomstarter"),("Ulule","ulule")]:
    write(k+"-original-deliverable-decisions.ndjson",accepted[platform])
audit={"candidate_unique":len(by_key),"holds":len(holds),"accepted_before_historic_replay":{k:len(v) for k,v in accepted.items()},"regional_evidence":dict(Counter(r["decision"] for r in papers))}
(folder/"scope-quality-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
