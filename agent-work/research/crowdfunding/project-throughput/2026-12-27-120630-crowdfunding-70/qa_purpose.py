"""Hold pitches where affirming format needs an independent source witness."""
import json
from pathlib import Path
import re
import sys

holds, *files = map(Path, sys.argv[1:])
risk = re.compile(
    r"(?i)\b(?:mahjong|game|games|gaming|playable|play.?test|"
    r"player character|single.player|modul\w*|table.?top|d&d|cthulhu|"
    r"lovecraftian|sourcebooks?|world setting|atlas|rulebook|dice|"
    r"mapping|map creator|scenarios?|adventure setting|in this (?:second|third) installment|"
    r"pick your own adventure|choose where to go|choose your own|"
    r"gamer guides?|game store|board games?|megadungeon)\b"
)
held = []
for file in files:
    ready = []
    for row in map(json.loads, file.open(encoding="utf-8")):
        literal = row["title"] + " " + row["pitch"]
        if risk.search(literal):
            row.update(status="withheld",reason="A game-related or mixed offer signal requires source verification.")
            held.append(row)
        else:
            ready.append(row)
    file.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in ready),encoding="utf-8")
holds.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in held),encoding="utf-8")
