"""Find positively asserted concrete offers. Categories corroborate title and pitch."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata


GUARD = re.compile(r"\b(?:rpg\w*|ttrpg|table.?top|jdr|jeu\w*|games?|gaming|juegos?|rollenspiel|d&d|dnd|hex\w*|map\w*|atlas|dice|miniature\w*|wilderness|dungeon\w*|fantasy|lore|campaign\s+setting|adventure\w*|role.?play\w*|escape room|worldbuilding|rulebook|scenario\w*|interactive|merch\w*|companion|wrap.up|re.launch\w*|rerun|relaun\w*|which we already|last campaign|previous campaign|new campaign|physical edition|virtual tabletop|licensed|franchise|supplement\w*|sequel|bundle|boxed set|add.on|included separately)\b", re.I)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("index", type=Path)
    parser.add_argument("matrix", type=Path)
    args = parser.parse_args()
    rules = []
    with args.matrix.open() as file:
        for line in file:
            group, categories, title, offer = line.rstrip("\n").split("\t")
            rules.append((group, set(categories.split(",")), re.compile(title,re.I),re.compile(offer,re.I)))
    tally = Counter()
    with gzip.open(args.index,"rt") as file:
        for line in file:
            row = json.loads(line)
            t,p = (unicodedata.normalize("NFC", row[k]) for k in ("title","pitch"))
            if GUARD.search(t + " " + p):
                continue
            hits = [(group,m.group(),n.group()) for group,c,a,b in rules if row["category"] in c
                    and (m := a.search(t)) and (n := b.search(p))]
            if len(hits)!=1:
                continue
            group,title,phrase = hits[0]
            print(json.dumps({**row,"rule":group,"title_evidence":title,"offer_evidence":phrase},ensure_ascii=False))
            tally[group]+=1
    print(json.dumps(tally),file=sys.stderr)


if __name__=="__main__":
    main()
