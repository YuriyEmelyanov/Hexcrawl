"""Assemble Boomstarter primary-source decisions and preserve the remainder."""
import argparse
import base64
import csv
import gzip
import json
from collections import Counter
from pathlib import Path
import re
from creator_witness import ALIAS, ROLE, MIX, evidence
from title_witness import paired
from story_witness import story_evidence
from deliverable_witness import declared_deliverable
from native_archive import route

root=Path(__file__).parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--preview",action="store_true")
args=parser.parse_args()
def write(name,data):
    (root/name).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
inventory=[json.loads(line) for line in (root/"joined.ndjson").read_text().splitlines()]
manual={}
p=root/"manual.tsv"
if p.is_file():
    for line in csv.reader(p.open(),delimiter="\t"):
        native,rule,anchor,*links=line
        assert int(native) not in manual
        manual[int(native)]=(rule,anchor,links)
fresh={}
for name in ("primary-captures.ndjson", "primary-bulk-snapshot.ndjson"):
    capture_file=root/name
    if not capture_file.is_file():
        continue
    for pos,line in enumerate(capture_file.read_text().splitlines(),1):
        try:
            row=json.loads(line)
        except json.JSONDecodeError:
            continue
        ident=row["expected_native_id"]
        assert ident not in fresh
        fresh[ident]=dict(row,frame_file=name,frame_row=pos)
decisions=[]
holds=[]
for row in inventory:
    ident=row["native_id"]
    variants=row["creator_frames"]
    hold=None
    full=fresh.get(ident)
    if full and (full["status"]!="ready_to_review" or full.get("native_id")!=ident
                  or route(full["canonical_url"])!=route(row["canonical_url"])
                  or " ".join(full["title"].casefold().split()).replace("ё","е")
                         !=" ".join(row["title"].casefold().split()).replace("ё","е")):
        full=None
    excerpt=None
    if any(ALIAS.search(x["title"]+" "+x["pitch"]) for x in variants):
        hold="possible_relaunch"
    elif ident in manual:
        label,anchor,links=manual[ident]
        main=max(variants,key=lambda x:len(x["pitch"]))
        if label=="hold":
            hold=anchor
        elif links and full:
            main=full
            excerpt=anchor
        elif links:
            hold="manual_original_identity_not_verified"
    elif full and (strong:=story_evidence(full) or declared_deliverable(full)):
        main=full
        label,anchor,excerpt=strong
        links=[]
    elif (any(ROLE.search(x["title"]+" "+x["pitch"]) or MIX.search(x["title"]+" "+x["pitch"]) for x in variants)
          or row["prior_hold"] in ("tabletop_or_mixed_scope","manual_scope_or_potential_relaunch_requires_check")):
        hold="tabletop_mixed_or_alias_recheck"
    else:
        matches=[(r,hit) for r in variants if (hit:=paired(r["title"],r["pitch"]) or evidence(r["title"],r["pitch"]))]
        if not matches or len({hit[0] for _,hit in matches})>1:
            hold="creator_short_text_insufficient_or_conflicting"
        else:
            main,(label,anchor)=max(matches,key=lambda x:len(x[0]["pitch"]))
            links=[]
    if hold:
        holds.append([ident,hold])
        continue
    rec=dict(platform="Boomstarter",native_id=ident,title=row["title"],canonical_url=row["canonical_url"],
        verdict="excluded",disposition=label,scope_evidence=anchor,archived_creator_pitch=main["pitch"],
        archive_url=main["archive_url"],source_sha256=main["source_sha256"],archive_file=main["frame_file"],
        archive_row=main["frame_row"],population_source=row["population_source"],
        launch_proof=row["population_launch_proof"],platform_outcome=row["population_outcome"],
        ended_before_archived_snapshot=row["capture"][:8])
    if links:
        rec["additional_first_party_sources"]=links
    if excerpt:
        rec["original_description_witness"]=excerpt[:350]
    decisions.append(rec)
seen={r["native_id"] for r in decisions}
assert len(seen)==len(decisions) and len({r[0] for r in holds})==len(holds)
assert len(inventory)==len(holds)+len(decisions) and not seen & {r[0] for r in holds}
if args.preview:
    for r in decisions:
        print(r["native_id"],r["disposition"],r["title"],r["archived_creator_pitch"],r["scope_evidence"],sep="\t")
for path in root.glob("decisions-*.ndjson"):
    path.unlink()
for pos in range(0,len(decisions),48):
    (root/f"decisions-{pos:04d}.ndjson").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in decisions[pos:pos+48]))
write("credited-ids.json",sorted(seen))
write("next-native-ids.json",[r[0] for r in holds])
(root/"open-status.json.gz.b64").write_text(base64.b64encode(gzip.compress(json.dumps(holds,separators=(",",":"),ensure_ascii=False).encode(),mtime=0)).decode()+"\n")
write("fresh-attempted.json",sorted(fresh))
write("original-api-exceptions.json",[
    {"native_id":i,"status":r["status"],"error":r.get("observed_error"),"archive_url":r["archive_url"]}
    for i,r in sorted(fresh.items()) if r["status"]!="ready_to_review"
])
write("merge-audit.json",{"reviewed":len(decisions),"eligible_frontier":len(inventory),"unresolved":len(holds),
      "originals_attempted":len(fresh),"originals_returned":sum(x["status"]=="ready_to_review" for x in fresh.values()),
      "originals_unattempted_and_unresolved":sum(h[0] not in fresh for h in holds),"attempted_and_retained":sum(h[0] in fresh for h in holds),
      "fresh_original_decisions":sum(bool(r.get("original_description_witness")) for r in decisions),
      "transport_errors":dict(Counter(r["observed_error"] for r in fresh.values() if r.get("observed_error"))),
      "by_rule":dict(Counter(r["disposition"] for r in decisions)),"remaining_reasons":dict(Counter(r[1] for r in holds))})
