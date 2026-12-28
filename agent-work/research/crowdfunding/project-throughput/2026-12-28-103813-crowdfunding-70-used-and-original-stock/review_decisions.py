"""Combine separately checked evidence and hold conflicting or reused offer texts."""
from collections import Counter, defaultdict
from pathlib import Path
import json
import re
import sys
import unicodedata

folder=Path(sys.argv[1])

def rows(path):
    if path.exists():
        with path.open() as f:
            yield from map(json.loads,f)

def write(path, records):
    with path.open("w") as f:
        for record in records:
            print(json.dumps(record,ensure_ascii=False),file=f)

def standard(s):
    return " ".join(re.sub(r"[^\w]+"," ",unicodedata.normalize("NFKC",s or "").casefold()).split())

def native(r):
    return r["platform"],str(r["native_id"])

def text_keys(r):
    title=standard(r.get("title"))
    pitch=standard(r.get("original_pitch",r.get("pitch")))
    if len(title)>=10: yield "title",title
    if len(pitch)>=45: yield "pitch",pitch

manual=json.loads((folder/"manual-holds.json").read_text())
man_boom=json.loads((folder/"manual-boom-holds.json").read_text())
proposals={}
raw=[
    ("kickstarter-purpose",folder/"original-direct-clause-decisions.ndjson"),
    ("kickstarter-purpose",folder/"utility/original-direct-clause-decisions.ndjson"),
    ("kickstarter-purpose",folder/"variants/original-direct-clause-decisions.ndjson"),
    ("kickstarter-paid-output",folder/"paid/executable-review-provisional.ndjson"),
    ("boomstarter-actual-offer",folder/"original-boomstarter-creator-decisions.ndjson"),
    ("boomstarter-actual-offer",folder/"boom-next/original-boomstarter-creator-decisions.ndjson"),
]
for kind,path in raw:
    for source in rows(path):
        proposals.setdefault(native(source),(kind,source))

# Compare title and pitch signals for every remaining candidate to the
# already collected original offer inventories, not just this batch.
target={k for k in proposals}
lookup = defaultdict(set)
for path in (
    Path("batch70/next28/guarded-input.ndjson"),Path("batch70/restore/web-residual.ndjson"),
    Path("batch70/next39/archive/variant-screen-input.ndjson"),
    Path("batch70/last/joined-residual.ndjson"),
    Path("batch70/next49/boom-native-holds-full.ndjson"),
    Path("batch70/next50/boom-native-holds-full.ndjson"),
):
    for r in rows(path):
        if r.get("platform") and r.get("native_id") and native(r) in target:
            for field,value in text_keys(r):
                lookup[r["platform"],field,value].add(native(r))
aliases=defaultdict(set)
for path in (
    Path("batch70/next28/guarded-input.ndjson"),Path("batch70/restore/web-residual.ndjson"),
    Path("batch70/next39/archive/variant-screen-input.ndjson"),
    Path("batch70/last/joined-residual.ndjson"),
    Path("batch70/next49/boom-native-holds-full.ndjson"),
    Path("batch70/next50/boom-native-holds-full.ndjson"),
):
    for r in rows(path):
        if not (r.get("platform") and r.get("native_id")):
            continue
        key=native(r)
        for field,value in text_keys(r):
            matched=lookup.get((key[0],field,value))
            if matched:
                for original in matched.difference({key}):
                    aliases[original].add((field,key[1]))

held=[]
by_group=defaultdict(list)
verified_alias_exceptions=set()  # No unresolved source collisions are overridden.
for key,(group,source) in proposals.items():
    reason=(manual if key[0]=="Kickstarter" else man_boom).get(key[1])
    if not reason and aliases[key] and key not in verified_alias_exceptions:
        reason="same original title or pitch on another native project; hold potentially repeated launch"
    if reason:
        held.append({"platform":key[0],"native_id":key[1],"title":source["title"],
                     "canonical_url":source["canonical_url"],"reason":reason,
                     "possible_aliases":[{"field":f,"other_native_id":i} for f,i in sorted(aliases[key])]})
        continue
    verdict=dict(source)
    if group=="kickstarter-purpose":
        verdict["rule"]=verdict["rule"].replace("source_pitch_goal_explicit_", "original_named_purpose_")
    elif group=="kickstarter-paid-output":
        for old,new in (("digital_format","primary_format"),("release_platform","reward_witness"),
                        ("interface_evidence","production_witness")):
            verdict[new]=verdict.pop(old)
    by_group[group].append(verdict)

for group in sorted({kind for kind,p in raw}):
    write(folder/(group+"-decisions.ndjson"),by_group[group])
write(folder/"identity-and-scope-holds.ndjson",held)
report={"candidate_unique":len(proposals),"accepted_before_historic_replay":{k:len(v) for k,v in by_group.items()},
        "hold_reason_counts":dict(Counter("possible_alias" if r["possible_aliases"] else "manual_scope" for r in held))}
(folder/"scope-quality-audit.json").write_text(json.dumps(report,indent=2)+"\n")
print(report)
