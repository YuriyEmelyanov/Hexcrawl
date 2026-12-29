"""List potential aliases by a shared canonical route or highly similar title."""
import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path
import re
from native_archive import route

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("batch",type=Path)
parser.add_argument("source",type=Path)
parser.add_argument("--ids",default="credited-ids.json")
args = parser.parse_args()
q = args.batch

def read(path):
    if path.suffix==".gz":
        return gzip.open(path,"rt",encoding="utf-8")
    return path.open()

projects={}
historical=[q.parent/p/"joined.ndjson" for p in ("batch79","batch80","batch81","batch82","batch83")]
historical.extend(
    q.parent / f"batch{batch}" / name
    for batch in (110, 111, 113, 115, 116, 117, 121)
    for name in ("adjudication-roster.ndjson", "originals.ndjson", "successful-native-join.ndjson",
                 "success-originals.ndjson", "new-population.ndjson")
)
for path in sorted(args.source.glob("*.ndjson*"))+historical+[q/"adjudication-roster.ndjson",q/"originals.ndjson",q/"successful-native-join.ndjson",q/"success-originals.ndjson"]:
    with read(path) as file:
        for line in file:
            item=json.loads(line)
            native=item.get("native_id")
            if native and (title:=item.get("title")):
                rec=projects.setdefault(int(native), {"title":set(), "routes":set(), "pitches":set()})
                rec["title"].add(title)
                pitch=item.get("pitch") or item.get("archived_creator_pitch") or ""
                if len(pitch)>=45:
                    rec["pitches"].add(" ".join(re.findall(r"\w+",pitch.casefold().replace("ё","е"))))
                for frame in item.get("creator_frames",[]):
                    pitch=frame.get("pitch") or ""
                    if len(pitch)>=45:
                        rec["pitches"].add(" ".join(re.findall(r"\w+",pitch.casefold().replace("ё","е"))))
                if locator:=item.get("canonical_url") or item.get("source_url") or item.get("url"):
                    if "boomstarter.ru/projects/" in locator:
                        rec["routes"].add(route(locator[locator.index("https://boomstarter.ru/projects/"):] if "https://boomstarter.ru/projects/" in locator else locator))
def words(title):
    return set(re.findall(r"[a-zа-я0-9]{2,}",title.casefold().replace("ё","е")))

by_word=defaultdict(set)
by_route=defaultdict(set)
by_creator=defaultdict(set)
by_pitch=defaultdict(set)
title_words={}
for native,rec in projects.items():
    title_words[native]=[(t,words(t)) for t in sorted(rec["title"])]
    for title,tokens in title_words[native]:
        for token in tokens:
            by_word[token].add(native)
    for pitch in rec["pitches"]:
        by_pitch[pitch].add(native)
    for locator in rec["routes"]:
        by_route[locator].add(native)
        if "/" in locator:
            by_creator[locator.split("/",1)[0]].add(native)
new=json.loads((q/args.ids).read_text())
output={}
for native in new:
    rec=projects[native]
    candidates=set()
    for title,tokens in title_words[native]:
        for token in tokens:
            if len(by_word[token])<=400:
                candidates.update(by_word[token])
    same_route=set().union(*(by_route[locator] for locator in rec["routes"]))
    same_pitch=set().union(*(by_pitch[pitch] for pitch in rec["pitches"]))
    creators={locator.split("/",1)[0] for locator in rec["routes"] if "/" in locator}
    same_creator=set().union(*(by_creator[c] for c in creators))
    for other in (candidates|same_route|same_pitch|same_creator)-{native}:
        pair=tuple(sorted((native,other)))
        if pair in output:
            continue
        for title, a in title_words[native]:
            for alt,b in title_words[other]:
                shared=a&b
                uncommon={word for word in shared if len(word)>=5 and 1<len(by_word[word])<=15}
                shared_identity=other in same_creator and bool(uncommon) and (len(shared)>=2 or min(len(a),len(b))==1)
                if other in same_route or other in same_pitch or shared_identity or (a==b and a) or (len(shared)>=3 and len(shared)/min(len(a),len(b))>=0.95 and len(shared)/len(a|b)>=0.65):
                    output[pair]=[native,title,other,alt,"same_route" if other in same_route else "exact_author_pitch" if other in same_pitch else "creator_title_match" if shared_identity else "title_overlap"]
for row in sorted(output.values()):
    print(*row,sep="\t")
