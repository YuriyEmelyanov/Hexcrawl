"""Hold related archive launches for positive identification before assigning coverage."""
from collections import defaultdict
import gzip
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit

def words(value):
    return " ".join(re.findall(r"[^\W_]+",unicodedata.normalize("NFKC",value.casefold())))

def signatures(row):
    title=words(row["title"])
    text=words(row["pitch"])
    parts=urlsplit(row["canonical_url"]).path.strip("/").split("/")
    creator=parts[1] if len(parts)>2 and parts[0]=="projects" else ""
    if len(title.split())>=3:
        yield ("title",title)
    if len(text.split())>=8:
        yield ("pitch",text)
    if creator and len(title.split())>=5:
        yield ("creator and title stem",creator+" "+ " ".join(title.split()[:5]))

archive,folder=map(Path,sys.argv[1:3])
manual=folder/"kickstarter-early-decisions.ndjson"
manual_holds=folder/"kickstarter-early-holds.ndjson"
rule_path=folder/"specific-provisional.ndjson"
by_manual={row["native_id"]:row for row in map(json.loads,manual.read_text().splitlines())}
inspected={row["native_id"] for row in map(json.loads,(folder/"ks-early.ndjson").read_text().splitlines())}
provisional=list(map(json.loads,rule_path.read_text().splitlines()))
# Rule nominations are reviewed in archive order. Entries judged ambiguous stay out.
rechecked=[row for i,row in enumerate(provisional,1) if i not in {6,18,22,30,35,45,46,70,71}]
rules={r["native_id"]:r for r in rechecked if r["native_id"] not in inspected}
candidates={**rules,**by_manual}
indices=defaultdict(set)
for native,row in candidates.items():
    for key in signatures(row):
        indices[key].add(native)
matches=defaultdict(dict)
with gzip.open(archive,"rt") as source:
    for row in map(json.loads,source):
        for key in signatures(row):
            for native in indices.get(key,()):
                if native!=row["native_id"]:
                    matches[native][row["native_id"]]={"native_id":row["native_id"],"title":row["title"],
                                                       "url":row["canonical_url"],"relation":key[0]}
def write(path,rows):
    path.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
with manual_holds.open("a") as out:
    for native,related in matches.items():
        row=candidates[native]
        row.update(status="withheld",reason="Related project in stocked archive. Independent launch relationship remains unresolved.",
                   suspected_related_launches=list(related.values()))
        print(json.dumps(row,ensure_ascii=False),file=out)
write(manual,(row for native,row in by_manual.items() if native not in matches))
write(folder/"kickstarter-specific-decisions.ndjson",(row for native,row in rules.items() if native not in matches))
write(folder/"identity-holds.ndjson",({"native_id":native,"matches":list(link.values())} for native,link in matches.items()))
write(folder/"kickstarter-specific-holds.ndjson",({**row,"status":"withheld","reason":"The matching words do not establish the primary format or a separate launch."}
      for row in provisional if row not in rechecked and row["native_id"] not in inspected))
