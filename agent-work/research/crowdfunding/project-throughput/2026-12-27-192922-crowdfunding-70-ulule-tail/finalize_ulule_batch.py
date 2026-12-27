"""Preserve original sources, classify manually audited exceptions, and write an exact queue cursor."""
import argparse
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path

from review_structured_rewards import MIXED
from ulule_delivery_evidence import dehtml, RISK

def readrows(path):
    if path.exists():
        return list(map(json.loads,path.open()))
    return []

def write(path,payload):
    path.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n")

def lines(path,records):
    path.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in records))

def packed(directory,stem,records,width):
    result=[]
    for offset in range(0,len(records),width):
        block=records[offset:offset+width]
        raw="".join(json.dumps(r,ensure_ascii=True,separators=(",",":"))+"\n" for r in block).encode()
        target=directory/f"{stem}-{offset:05d}.ndjson.gz"
        target.write_bytes(gzip.compress(raw,mtime=0))
        result.append({"file":target.name,"count":len(block),"sha256":sha256(target.read_bytes()).hexdigest()})
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out",type=Path)
    parser.add_argument("prior_queue",type=Path)
    parser.add_argument("public_results",type=Path)
    parser.add_argument("--manual",type=Path,required=True)
    parser.add_argument("--archived",type=Path)
    parser.add_argument("--retry-results",type=Path)
    parser.add_argument("--write-queue",action="store_true")
    args=parser.parse_args()
    d=args.out
    manual=json.loads(args.manual.read_text())
    all_rows=readrows(args.public_results)
    attempted={r["batch_position"]:r for r in all_rows}
    assert len(attempted)==len(all_rows)
    queue=readrows(args.prior_queue)
    assert all(r["batch_position"]==i for i,r in enumerate(queue))
    matched={str(r["native_id"]):r for r in readrows(d/"ulule-reward-tier-raw.ndjson")}
    vetted={}
    quality=d/"tier-review-holds.json"
    excluded=json.loads(quality.read_text()) if quality.is_file() else {}
    for native,row in matched.items():
        if native not in excluded:
            vetted[native]=row
    overrides_path=d/"manual-budget-overrides.json"
    overrides=json.loads(overrides_path.read_text()) if overrides_path.is_file() else {}
    retried=readrows(args.retry_results) if args.retry_results else []
    assert {r["batch_position"] for r in retried}.isdisjoint(attempted)
    for row in all_rows+retried:
        native=str(row["native_id"])
        if native not in overrides or row["status"]!="retrieved":
            continue
        compact={k:row[k] for k in ("native_id","canonical_url","launch_utc","title","language","source_url",
                                   "body_sha256","project_source_fields","batch_position")}
        locator=overrides[native]["budget_locator"]
        paragraphs=dehtml(row.get("project_uses") if locator.startswith("A quoi") else row.get("project_description"))
        assert paragraphs,native
        compact["funding_source_excerpt"]=" ".join(paragraphs)[:295]
        vetted[native]=dict(compact,**overrides[native],platform="Ulule",status="excluded_explicit_non_target_offer")
    for row in readrows(d/"ulule-reward-witness-raw.ndjson"):
        native=str(row["native_id"])
        if native in manual["archived_reward_reclassifications"] and native not in vetted:
            vetted[native]={**row,**manual["archived_reward_reclassifications"][native]}
    archived_candidates=set(manual["resolved_campaigns"])|set(k for k in manual["hold"] if k.isdigit())
    for native in archived_candidates:
        record=d/f"api-sample-{native}.json"
        if not record.is_file():
            assert native in manual["hold"],native
            continue
        data=json.loads(record.read_text())
        assert str(data["id"])==native and data["finished"] is True and data.get("absolute_url","").startswith("https://www.ulule.com/"),native
        entry={
            "platform":"Ulule","native_id":int(native),"title":data.get("name_fr"),
            "source_url":f"https://api.ulule.com/v1/projects/{native}","canonical_url":data["absolute_url"],
            "launch_utc":data["date_start"],"source_body_sha256":sha256(record.read_bytes()).hexdigest(),
            "observed_funding":{"supporters_count":data["supporters_count"],"orders_count":data["orders_count"],
                                "amount_raised":data["amount_raised"],"currency":data["currency"],"finished":data["finished"]},
            **manual["resolved_campaigns"].get(native,manual["hold"].get(native,{}))
        }
        if native in manual["resolved_campaigns"]:
            vetted[native]=dict(entry,status="excluded_explicit_non_target_offer")
            manual["resolved_campaigns"][native]=entry
        else:
            manual["hold"][native]=entry
    lines(d/"ulule-structured-reward-decisions.ndjson",vetted.values())
    cursor=[]
    status=Counter()
    for pos,r in sorted(attempted.items()):
        n=str(r["native_id"])
        if n in vetted:
            disposition="accepted_pending_native_replay"
        elif n in excluded:
            disposition="manual_scope_hold"
        elif r["status"]!="retrieved":
            disposition=r["status"]
        elif not r["public_reward_descriptions"]:
            disposition="reward_description_absent"
        else:
            corpus=" ".join(dehtml(r.get("project_description"))+dehtml(r.get("project_uses")))
            disposition="target_or_companion_hold" if RISK.search(corpus) or MIXED.search(corpus) else "insufficient_named_reward_and_offer_evidence"
        status[disposition]+=1
        cursor.append({"native_id":r["native_id"],"queue_position":pos,"disposition":disposition,
                       "source_url":r["source_url"],"source_sha256":r.get("body_sha256"),
                       "http":r.get("http",200 if r["status"]=="retrieved" else None),
                       "original_reward_ids":[t["id"] for t in r.get("public_reward_descriptions",[])],
                       "reason":excluded.get(n)})
    compact=packed(d,"reward-read-cursor",cursor,600)
    queue_parts=packed(d,"reward-queue",queue,850) if args.write_queue else []
    ordered=sorted(attempted)
    if ordered:
        assert ordered == list(range(ordered[0], ordered[-1] + 1)), "Reward cursor has a gap"
    write(d/"reward-read-cursor.json",{
       "scope":"Exact known original Ulule launch ID, canonical route and UTC day. Project JSON to retrieve the creator's public reward description fields.",
       "scope_ref":"https://developers.ulule.com/docs/ulule-api/",
       "start_position":ordered[0] if ordered else None,"last_position":ordered[-1] if ordered else None,
       "queue_size":len(queue),"next_position":ordered[-1]+1 if ordered and ordered[-1]+1<len(queue) else None,
       "attempted_positions_this_batch":len(ordered),
       "queue_parts":queue_parts,"read_parts":compact,"disposition_counts":status,
       "observed_http_counts":Counter(str(x['http']) for x in cursor),
       "quality_records_withheld":excluded})
    write(d/"material-checks.json",dict(manual,manual_budget_overrides=overrides))
    print(json.dumps({"before_native_replay":len(vetted),"cursor_counts":status},ensure_ascii=False))

if __name__=="__main__":
    main()
