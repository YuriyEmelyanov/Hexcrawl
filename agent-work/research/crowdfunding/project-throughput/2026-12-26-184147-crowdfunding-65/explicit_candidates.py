"""Find archived, complete and explicitly stated non-target offers for audit."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys

HOLD = re.compile(r"\b(?:rpg\w*|ttrpg|table.?top|jdr|jeux?|games?|gaming|juegos?|rollenspiel|d&d|dnd|hex\w*|maps?|atlas|dice|miniature\w*|dungeon\w*|fantasy|lore|fantastique|campaign setting|adventures?|role.?play\w*|escape room|worldbuild\w*|rulebook|scenarios?|interactive|merch\w*|companion|wrap.up|re.launch\w*|rerun|relaun\w*|which we already|last campaign|previous campaign|new campaign|physical edition|virtual tabletop|licensed|franchise|supplement\w*|sequel|bundle|boxed set|add.on|included separately|stretch goals?)\b", re.I)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("index", type=Path)
    parser.add_argument("rules", type=Path)
    parser.add_argument("block", nargs="*", type=Path)
    args = parser.parse_args()
    blocked = {int(json.loads(record)["native_id"]) for path in args.block for record in path.open()}
    rules = []
    with args.rules.open() as file:
        for line in file:
            group, buckets, text_pattern = line.rstrip("\n").split("\t")
            rules.append((group, set(buckets.split(",")), re.compile(text_pattern, re.I)))
    tally = Counter()
    with gzip.open(args.index, "rt") as file:
        for line in file:
            row = json.loads(line)
            if int(row["native_id"]) in blocked:
                continue
            title, pitch = row["title"], row["pitch"]
            if len(pitch.split()) < 8 or HOLD.search(title + " " + pitch):
                continue
            matches = [(group, m.group()) for group, categories, pattern in rules
                       if row["category"] in categories and (m := pattern.search(pitch))]
            if len(matches) != 1:
                continue
            group, evidence = matches[0]
            print(json.dumps({**row, "rule": group, "explicit_source_phrase": evidence}, ensure_ascii=False))
            tally[group] += 1
    print(json.dumps(tally), file=sys.stderr)

if __name__ == "__main__":
    main()
