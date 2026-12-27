"""Conservatively hold source-ambiguous combinations revealed by quality checks."""
import json
from pathlib import Path
import re
import sys

holds, *files = map(Path,sys.argv[1:])
withheld=[]
ambiguous= re.compile(
    r"(?i)\b(?:visual novel|immersive|shared world|multiple media|animated and interactive|"
    r"modular system|modular buildings?|multi.level board|terrain|battlefields?|"
    r"modular 3d|tile set|printable locations?|fantasy terrain|"
    r"like to play|would you play|help me develop a 3d|"
    r"the game of bakeries|competition has started|writers and game designers|"
    r"standalone expansion|twists to your gaming|homebrew setting)\b"
)
for file in files:
    kept=[]
    for row in map(json.loads,file.open(encoding="utf-8")):
        body=f"{row['title']} {row['pitch']}"
        if ambiguous.search(body) and not (
            "digital-only" in row["rule"] and re.search(r"(?i)\b(?:android|ios|windows|steam|xbox|playstation|nintendo switch)\b",row["pitch"])
        ):
            row.update(status="withheld",reason="Possible mixed offer or unclear relation between the stated object and the creator's product.")
            withheld.append(row)
        elif row["native_id"] in {616531457,1936716634,2024335127,678577939}:
            row.update(status="withheld",reason="Inspect the creator's original purpose before admission.")
            withheld.append(row)
        else:
            kept.append(row)
    file.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in kept),encoding="utf-8")
holds.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in withheld),encoding="utf-8")
