"""Find conflicts in the full named Ulule launch index before accepting new credit."""

import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path
import re
from screen import norm, route

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("population",type=Path)
parser.add_argument("decisions",type=Path)
args=parser.parse_args()

def normalized(text):
    return " ".join(re.findall(r"\w+",norm(text)))

def inspect_key(row):
    t=normalized(row["title"])
    p=normalized(row["pitch"])
    stem=route(row["canonical_url"])
    return t,p,stem

population={}
titles=defaultdict(set)
pitches=defaultdict(set)
slugs=defaultdict(set)
with gzip.open(args.population,"rt") as source:
    for row in map(json.loads,source):
        ident=row["native_id"]
        t,p,slug=inspect_key(row)
        population[ident]=row
        if len(t)>=9:
            titles[t].add(ident)
        if len(p)>=52:
            pitches[p].add(ident)
        if slug:
            slugs[re.sub(r"[-_/][0-9]{1,3}$","",slug)].add(ident)
reported=set()
for v in map(json.loads,args.decisions.open()):
    i=v["native_id"]
    row=population[i]
    t,p,slug=inspect_key(row)
    slug_key=re.sub(r"[-_/][0-9]{1,3}$","",slug)
    conflicts=defaultdict(set)
    for reason,values in (("same_title",titles[t]),("same_pitch",pitches[p]),("related_route",slugs[slug_key])):
        for native in values-{i}:
            conflicts[native].add(reason)
    for old,reasons in sorted(conflicts.items()):
        pair=tuple(sorted((i,old)))
        if pair in reported:
            continue
        reported.add(pair)
        a,b=population[i],population[old]
        print(i,old,"+".join(sorted(reasons)),a["launch_utc"][:10],b["launch_utc"][:10],
              a["title"].replace("\t"," ")[:95],b["title"].replace("\t"," ")[:95],sep="\t")
