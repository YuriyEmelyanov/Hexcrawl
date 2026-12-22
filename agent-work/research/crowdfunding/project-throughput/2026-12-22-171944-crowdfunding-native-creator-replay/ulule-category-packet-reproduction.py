"""Pack only newly collected first-party pages and purpose decisions."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import re

c=argparse.ArgumentParser(description=__doc__)
c.add_argument("work",type=Path)
c.add_argument("shared",type=Path)
c.add_argument("label")
c.add_argument("results_file")
c.add_argument("cursor_map_json",type=Path)
args=c.parse_args()
w=args.work
d=json.loads((w/args.results_file).read_text())
starts={int(k):v for k,v in json.loads(args.cursor_map_json.read_text()).items()}
skips={193203,196600,202714,208118,210475,221764,221388,224442,225096,227853,229709,232511,235327,239299,176843,218945}
thinner=re.compile(r"^(?:court[- ]métrage (?:[dD]e fiction|étudiant)|long[- ]métrage (?:de fiction|indépendant)|aimons la musique|"
 r"nouvel album|premier album|soutenez le projet|un film de (?:fin d[’']année|fin d[’']études))\s*!?$",re.I)
protect=re.compile(r"\b(?:jeu[x]?|game|rpg|r[ôo]le|interacti\w+|escape|ttrpg|hex|g[ée]n[ée]r\w+ de carte|dragons?|d[od]njon\w*)\b",re.I)
selected=[]
held=[]
for row in d["rows"]:
    loc=row["source_locator"]
    if row["previous_global_archive_contains_id"] or loc["requested_tag_id"] not in starts or loc["offset"]<starts[loc["requested_tag_id"]]:
        continue
    nid=row["native_id"]
    title,pitch,*_=d["audit"][str(nid)]
    if nid in skips or not title or not pitch or protect.search(title+" "+pitch):
        why="A previously held, mixed offer or protected game signal requires exact original product evidence."
        held.append({k:v for k,v in row.items() if k not in ("status","basis")}|{"reason":why})
    elif thinner.fullmatch(pitch.strip()) and len(title)<8:
        why="Named work and author pitch identify a medium but provide too little about the particular production."
        held.append({k:v for k,v in row.items() if k not in ("status","basis")}|{"reason":why})
    else:
        selected.append(row)
b=[]
for pos in range(0,len(selected),125):
    label=f"ulule-{args.label}-{pos//125+1:02}"
    (w/(label+".json")).write_text(json.dumps({"rows":selected[pos:pos+125],"pending":held if not b else []},ensure_ascii=False))
    b.append([label,len(selected[pos:pos+125])])
archive_refs={}
for tag,first in starts.items():
    files=sorted((f for f in args.shared.glob(f"ulule-2026-12-22-tag-{tag}-offset-*.json") if int(f.stem.split("-")[-1])>=first),key=lambda f:int(f.stem.split("-")[-1]))
    for i in range(0,len(files),10):
        chunk=[json.loads(f.read_text()) for f in files[i:i+10]]
        offsets=[q["meta"]["offset"] for q in chunk]
        plain=json.dumps(chunk,ensure_ascii=False,separators=(",",":")).encode()
        z=gzip.compress(plain,mtime=0,compresslevel=9)
        name=f"ulule-tag-{tag}-offsets-{offsets[0]}-{offsets[-1]}.json.gz"
        (w/name).write_bytes(z)
        archive_refs[name]={"tag_id":tag,"offsets":offsets,"records":sum(len(r['projects']) for r in chunk),
            "gzip_sha256":hashlib.sha256(z).hexdigest(),"plain_sha256":hashlib.sha256(plain).hexdigest(),"bytes":len(z)}
complete_open=d["open_native_ids"]
complete_open.extend([[r["native_id"],r["launch_year"],r["source_locator"]["requested_tag_id"],r["source_locator"]["offset"],r["reason"]] for r in held])
pending={"fields":d["open_fields"],"rows":complete_open}
raw=json.dumps(pending,ensure_ascii=False,separators=(",",":")).encode()
z=gzip.compress(raw,mtime=0,compresslevel=9)
name=f"ulule-category-pending-{args.label}.json.gz"
(w/name).write_bytes(z)
archive_refs[name]={"records":len(complete_open),"gzip_sha256":hashlib.sha256(z).hexdigest(),"plain_sha256":hashlib.sha256(raw).hexdigest(),"bytes":len(z),"pending_index":True}
summary={"batches":b,"reviewed":len(selected),"held":len(held),
    "source_packs":archive_refs,"candidate_counts":d['counts'],"unique_in_this_archive_run":d['unique_ids'],
    "recent_global_archive_overlap":d['unique_ids']-d['novel_ids'],"by_utc_start_year_novel_to_prior_global_archive":d['new_ids_by_year'],
    "pending_index":name,"archive_year_delta_by_original_utc_launch":Counter(r["launch_year"] for r in selected),
    "archive_delta_by_operator_tag":Counter(r["source_locator"]["requested_tag_id"] for r in selected),
    "source_inventory_by_operator_tag":d["results_by_source_tag"]}
path=w/(f"171944-ulule-{args.label}-plan.json")
path.write_text(json.dumps(summary))
print(len(selected),len(held),len(complete_open),b,d['novel_ids'],summary["archive_delta_by_operator_tag"])
