"""Use archived Boomstarter creator statements for previously uncredited named launches."""
import argparse
import base64
import csv
import gzip
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
from native_archive import route
from offer_rules import evidence, SCOPE, RELAUNCH

root=Path(__file__).parent
repo=root.parent
def load(path):
    return json.loads(path.read_text())
def rows(path):
    opener=gzip.open if path.suffix==".gz" else open
    with opener(path,"rt") as s:
        for index,line in enumerate(s,1):
            if line.strip():
                yield index,json.loads(line)
def write(name,data):
    (root/name).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
def gzip_json(name,data):
    encoded=gzip.compress(json.dumps(data,ensure_ascii=False,separators=(",",":")).encode(),mtime=0)
    (root/name).write_text(base64.b64encode(encoded).decode()+"\n")
def text(value):
    return " ".join((value or "").split()).casefold().replace("ё","е")

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview",type=int)
    args=parser.parse_args()
    inventory={r["native_id"]:r for _,r in rows(root/"queue.ndjson")}
    prior=set(load(root/"credit-ids.json"))
    assert len(prior)==5333 and not inventory.keys() & prior
    holds=defaultdict(list)
    paths=sorted((root/"source").glob("*original-campaign-holds-*.ndjson.gz"))
    paths+=sorted((repo/"batch70").glob("*003021*original-campaign-holds-*.ndjson.gz"))
    for source in paths:
        for pos,r in rows(source):
            i=r["native_id"]
            if i not in inventory or r.get("reason")!="offer_still_insufficient" or not r.get("pitch"):
                continue
            entry=inventory[i]
            if route(r["canonical_url"])!=entry["expected_route"] or text(r["title"])!=text(entry["title"]):
                continue
            if not r.get("archive_url") or not r.get("source_sha256"):
                continue
            old=dict(r, retained_source=source.name.replace("__","/").removeprefix("agent-work/research/crowdfunding/project-throughput/"), retained_row=pos)
            holds[i].append(old)
    network=list(r for _,r in rows(root/"captures.ndjson"))
    attempts={r["expected_native_id"]:r for r in network}
    assert len(network)==len(attempts)
    for i,r in attempts.items():
        if (r.get("status")=="ready_to_review" and i in inventory and r.get("native_id")==i
                and route(r["canonical_url"])==inventory[i]["expected_route"]
                and text(r["title"])==text(inventory[i]["title"])):
            holds[i].append(r)
    manual={}
    with (root/"manual.tsv").open() as f:
        for ident,rule,excerpt in csv.reader(f,delimiter="\t"):
            ident=int(ident)
            assert ident not in manual
            manual[ident]=(rule,excerpt)
    candidates=[]
    undecided={}
    qa=[]
    manual_holds = {2857, 3366, 21115, 67310, 157967, 215899, 218101}
    for i,r in inventory.items():
        variants=holds[i]
        if i in manual_holds:
            undecided[i]="manual_scope_or_potential_relaunch_requires_check"
            continue
        if not variants:
            since=attempts.get(i)
            undecided[i]=(since.get("observed_error",since["status"]) if since else "original_description_not_in_saved_projection")
            continue
        if any(RELAUNCH.search(x["title"]+" "+x["pitch"]+" "+x.get("story","")) for x in variants):
            undecided[i]="relaunch_cue_requires_check"
            continue
        explicit=[x for x in variants if SCOPE.search(x["title"]+" "+x["pitch"]+" "+x.get("story",""))]
        if i not in manual and explicit:
            undecided[i]="tabletop_or_mixed_scope"
            if args.preview:
                qa.append((i,r["title"],variants[0]["pitch"][:150],"tabletop_or_mixed_scope"))
            continue
        matched=[(x,hit) for x in variants if (hit:=evidence(x["title"],x["pitch"]))]
        if i in manual:
            best=max(variants,key=lambda x:len(x.get("story","")) or len(x["pitch"]))
            rule,anchor=manual[i]
            details={"rule":rule,"scope_evidence":anchor,"decision_kind":"manual_original_creator_offer"}
            locator="story" if best.get("story") else "title_and_creator_pitch"
        elif not matched or len({hit[0] for _,hit in matched})!=1:
            undecided[i]="creator_deliverable_not_sufficient"
            if args.preview:
                qa.append((i,r["title"],variants[0]["pitch"][:150],"scope_not_sufficient"))
            continue
        else:
            best,(label,subject,purpose)=max(matched,key=lambda x:len(x[0]["pitch"]))
            details={"rule":label,"scope_evidence":subject+" / "+purpose,"decision_kind":"explicit_title_and_creator_pitch"}
            locator="title_and_creator_pitch"
        data={"native_id":i,"platform":"Boomstarter","verdict":"excluded","title":r["title"],
          "canonical_url":r["canonical_url"],"source_url":best["archive_url"],"source_sha256":best["source_sha256"],
          "creator_pitch":best["pitch"],"creator_locator":locator,
          "retained_source":best.get("retained_source"),"retained_row":best.get("retained_row"),
          "population_source":r["population_source"],"population_url":r["population_url"],
          "platform_outcome":r["population_outcome"],"launch_proof":r["population_launch_proof"],
          "launch_window":{"earliest_supported_bound":"2012-08","latest_bound":r["capture"][:8],
          "date_basis":"Proof of prior launch with below-goal terminal status and dated public archived native campaign"},
          "end_witness":r["end_witness"],"queue_position":r["queue_position"],**details}
        if locator=="story":
            data["story_excerpt"]=best.get("story","")[:460]
        candidates.append(data)
    reviewed={r["native_id"] for r in candidates}
    assert len(candidates)==len(reviewed) and reviewed.isdisjoint(prior)
    assert set(undecided)|reviewed==inventory.keys() and reviewed.isdisjoint(undecided)
    if args.preview:
        for line in qa[:args.preview]:
            print(*line,sep="\t")
    for previous in root.glob("decisions-[0-9]*.ndjson"):
        previous.unlink()
    for pos in range(0,len(candidates),48):
        (root/f"decisions-{pos:04d}.ndjson").write_text(
            "".join(json.dumps(r,ensure_ascii=False)+"\n" for r in candidates[pos:pos+48])
        )
    write("credited-ids.json",sorted(reviewed))
    gzip_json("original-captures.json.gz.b64",network)
    write("fresh-attempted.json",sorted(attempts))
    write("original-api-exceptions.json",[
        {k:r.get(k) for k in ("expected_native_id","source_url","status","observed_error")}
        for r in network if r.get("observed_error")
    ])
    gzip_json("open-status.json.gz.b64",sorted(undecided.items()))
    retained=[i for i in inventory if i not in reviewed and i not in attempts]
    write("next-native-ids.json",retained)
    write("merge-audit.json",{
       "eligible_frontier":len(inventory),"historical_credit_exact":len(prior),
       "originals_attempted":len(network),"originals_returned":sum(x.get("status")=="ready_to_review" for x in network),
       "originals_unattempted_and_unresolved":len(retained),
       "exact_old_archived_description_records":sum(bool(v) for v in holds.values()),
       "attempted_and_retained":len(set(undecided)&attempts.keys()),
       "reviewed":len(reviewed),"unresolved":len(undecided),
       "exact_overlap_with_prior_credit":len(reviewed&prior),
       "by_rule":dict(Counter(r["rule"] for r in candidates)),
       "remaining_reasons":dict(Counter(undecided.values())),
       "transport_errors":dict(Counter(r.get("observed_error") for r in network if r.get("observed_error"))),
       "archive_ledger_sha256":{p.name:sha256(p.read_bytes()).hexdigest() for p in paths},
    })
    print(len(reviewed),"decision rows in",len(inventory),"exact known campaigns. Archived pitch or prose available for",sum(bool(v) for v in holds.values()),"IDs.")

if __name__=="__main__":
    main()
