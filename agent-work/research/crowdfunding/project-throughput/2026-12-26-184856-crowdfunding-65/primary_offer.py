"""Find reviewable offers supported by an explicit phrase independent of category."""
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import sys

fields, rules, guard = map(Path, sys.argv[1:4])
blocked = {int(line.rstrip().split("\t")[1]) for line in guard.open() if line.startswith("Kickstarter\t")}
for path in map(Path,sys.argv[4:]):
    for line in path.open():
        blocked.add(int(json.loads(line)["native_id"]))
hold = re.compile(r"\b(?:rpg\w*|ttrpg|table.?top|jdr|d&d|dnd|hex\w*|dice|miniature\w*|dungeon\w*|fantasy|lore|fantastique|campaign setting|role.?play\w*|escape room|worldbuild\w*|rulebook|scenarios?|companion|wrap.up|re.launch\w*|rerun|relaun\w*|which we already|last campaign|previous campaign|new campaign|physical edition|virtual tabletop|licensed|franchise|supplement\w*|sequel|bundle|boxed set|add.on|included separately|stretch goals?|gamer\w*|gamemaster|print.and.play|localiz\w*|split campaign)\b", re.I)
ruleset = []
for line in rules.open():
    label, parents, subs, motif = line.rstrip("\n").split("\t")
    ruleset.append((label, set(parents.split(",")), set(subs.split(",")) if subs else set(), re.compile(motif,re.I)))
results = Counter()
with gzip.open(fields,"rt") as source:
    for line in source:
        row = json.loads(line)
        if int(row["native_id"]) in blocked or row["profile_name"] and row["profile_name"] != row["title"]:
            continue
        pitch = row["pitch"]
        if hold.search(" ".join((row["title"],pitch,row["profile_blurb"]))):
            continue
        hits = {}
        for label, parents, subcategories, motif in ruleset:
            if row["category"] not in parents or subcategories and row["subcategory"] not in subcategories:
                continue
            if (match := motif.search(pitch)):
                hits[label] = ("pitch", match.group())
            elif (match := motif.search(row["profile_blurb"])) and len(row["profile_blurb"].split())>=10:
                hits[label] = ("profile_blurb", match.group())
        if len(hits)!=1:
            continue
        label,(field,phrase)=hits.popitem()
        row.update(rule=label,evidence_field=field,explicit_source_phrase=phrase,status="candidate")
        print(json.dumps(row,ensure_ascii=False))
        results[(label,field)] += 1
print(json.dumps([[label,field,count] for (label,field),count in results.items()]),file=sys.stderr)
