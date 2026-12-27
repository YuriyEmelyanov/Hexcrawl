"""Withhold target terms missed by the first pass and under-specified digital descriptions."""
import json
from pathlib import Path
import re
import sys

out, *targets = map(Path, sys.argv[1:])
raw_rpg = re.compile(r"(?i)\b(?:rpgs?|ttrpgs?|role.?playing|dungeon|fantasy atlas)\b")
explicit_game = re.compile(
    r"(?i)\b(?:video game|steam|xbox|playstation|nintendo switch|pc and|android|ios|"
    r"platformer|metroidvania|roguelike|multiplayer online|gameplay|simulation game)\b"
)
other_deliverable = re.compile(
    r"(?i)\b(?:podcast|we talk about|collector.s guide|guide to nintendo|"
    r"magazine|book about|research study|the definitive guide|documentary|game convention)\b"
)
fixes = []
for file in targets:
    output = []
    for row in map(json.loads, file.open(encoding="utf-8")):
        body = f"{row['title']} {row['pitch']}"
        if raw_rpg.search(body) or (
            row["rule"] == "X:explicit-digital-game" and (
                other_deliverable.search(body) or not explicit_game.search(row["pitch"])
            )
        ) or row["native_id"] in {67883850, 1803113040}:
            row.update(status="withheld", reason="The explicit product format requires further corroboration.")
            fixes.append(row)
        else:
            output.append(row)
    file.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in output), encoding="utf-8")
out.write_text("".join(json.dumps(row,ensure_ascii=False)+"\n" for row in fixes), encoding="utf-8")
