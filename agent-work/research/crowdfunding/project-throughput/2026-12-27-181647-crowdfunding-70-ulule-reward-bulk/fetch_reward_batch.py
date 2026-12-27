"""Read public Ulule project reward fields for previously known native launches in saved order."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import time

import reconcile
from ulule_delivery_evidence import dehtml, RISK

FORM=re.compile(r"\b(?:film|documentaire|court.m[eé]trage|photobook|roman|album|manga|cookbook|bande dessin[eé]e|"
                r"poésie|cin[eé]ma|vinyle|studio|enregistrement|exposition|concert|livre|disque|spectacle|"
                r"festival|book|show|poems?|concert|film|performances?|"
                r"th[eé][âa]tre|l[eé]gumes|cuisine|p[aâ]tisserie|restaurant|caf[eé]|artisan|"
                r"chansons?|usine|fabrication|jardin|[eé]cole|atelier|impression)\b",re.I)

def prepared(args):
    _, reviewed = reconcile.replay(args.repo,args.previous)
    unique={}
    route_to_ids={}
    for path in args.inputs:
        for record in map(json.loads,path.open()):
            if record.get("status")!="retrieved" or not record.get("canonical_url"):
                continue
            key,url=reconcile.record_identity(record,path)
            if key[0]!="Ulule" or key in reviewed:
                continue
            original=record.get("campaign_description") or ""
            uses=record.get("campaign_uses") or ""
            text=" ".join(dehtml(record["title"])+dehtml(record.get("pitch"))+dehtml(original)[:20])
            weight=(bool(FORM.search(text)) and not RISK.search(text), bool(uses.strip()), bool(original.strip()))
            score=sum(1<<int(i) for i,x in enumerate(reversed(weight)) if x)
            if key in unique:
                if reconcile.route(key,unique[key]["canonical_url"])!=reconcile.route(key,url):
                    route_to_ids.setdefault(reconcile.route(key,url),set()).update({key,"conflict"})
                if unique[key]["priority"]>=score:
                    continue
            route_to_ids.setdefault(reconcile.route(key,url),set()).add(key)
            unique[key]={k:record[k] for k in ("native_id","canonical_url","launch_utc","title","language")}
            unique[key].update(priority=score,previous_source=str(path),previous_body_hash=record.get("body_hash"))
    blocked=set().union(*(s for s in route_to_ids.values() if len(s)>1))
    rows=sorted((r for k,r in unique.items() if k not in blocked),key=lambda r:(-r["priority"],r["native_id"]))
    for index,row in enumerate(rows):
        row["batch_position"]=index
    args.queue.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
    print("Queue:",len(rows),"by priority:",Counter(r["priority"] for r in rows),flush=True)

def fetch(record):
    native=record["native_id"]
    source=f"https://api.ulule.com/v1/projects/{native}"
    common={"native_id":native,"source_url":source,"batch_position":record["batch_position"]}
    try:
        # Ordinary public endpoint, same client as the earlier verified source collection.
        result=subprocess.run(["curl","-sS","--max-time","8","--write-out","\n%{http_code}",source],
                              capture_output=True,timeout=10)
        payload,_,status=result.stdout.rpartition(b"\n")
        if result.returncode or status!=b"200":
            return dict(common,status="unavailable",http=status.decode("ascii","replace"),curl_exit=result.returncode)
        data=json.loads(payload)
        if (data.get("id")!=native or data.get("absolute_url","").rstrip("/")!=record["canonical_url"].rstrip("/") or
            data.get("date_start","")[:10]!=record["launch_utc"][:10] or data.get("finished") is not True):
            return dict(common,status="identity_or_phase_mismatch",http="200")
        lang=data.get("lang") or record["language"] or "fr"
        desc=data.get("description_"+lang)
        uses=data.get("description_funding_"+lang)
        rewards=[]
        for reward in data.get("rewards",[]):
            if reward.get("is_hidden"):
                continue
            reward_text=reward.get("description_"+lang) or reward.get("description_fr") or reward.get("description_en")
            desc_reward=" ".join(dehtml(reward_text))
            if desc_reward and reward.get("id"):
                rewards.append({"id":reward["id"],"description":desc_reward,"price":reward.get("price")})
        return dict(record,source_url=source,status="retrieved",language=lang,
                    body_sha256=sha256(payload).hexdigest(),
                    project_source_fields=["description_"+lang,"description_funding_"+lang],
                    project_description=desc,project_uses=uses,public_reward_descriptions=rewards,
                    returned_reward_count=len(data.get("rewards",[])))
    except (OSError,ValueError,TypeError,subprocess.TimeoutExpired) as error:
        return dict(common,status="unavailable",error_type=type(error).__name__)

def fetch_queue(args):
    rows=list(map(json.loads,args.queue.open()))[args.first:args.first+args.limit]
    completed=set()
    if args.output.exists():
        completed={r["batch_position"] for r in map(json.loads,args.output.open())}
    rows=[r for r in rows if r["batch_position"] not in completed]
    counts=Counter()
    deadline=time.monotonic()+args.seconds
    with args.output.open("a") as out,ThreadPoolExecutor(max_workers=args.workers) as pool:
        for start in range(0,len(rows),args.workers):
            if time.monotonic()>=deadline:
                break
            block=list(pool.map(fetch,rows[start:start+args.workers]))
            for r in block:
                counts[r.get("http",r["status"])]+=1
                print(json.dumps(r,ensure_ascii=False),file=out)
            out.flush()
            if any(r.get("http")=="429" for r in block):
                print("HTTP 429: paused at",rows[start]["batch_position"],flush=True)
                break
            if (start//args.workers)%5==0:
                print(rows[start]["batch_position"],counts,flush=True)
            time.sleep(.25)
    print("Read positions:",counts,flush=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest="action",required=True)
    queue=sub.add_parser("queue")
    queue.add_argument("repo",type=Path)
    queue.add_argument("previous",type=Path)
    queue.add_argument("queue",type=Path)
    queue.add_argument("inputs",nargs="+",type=Path)
    read=sub.add_parser("fetch")
    read.add_argument("queue",type=Path)
    read.add_argument("output",type=Path)
    read.add_argument("--first",type=int,default=0)
    read.add_argument("--limit",type=int,default=1600)
    read.add_argument("--workers",type=int,default=10)
    read.add_argument("--seconds",type=int,default=420)
    args=parser.parse_args()
    (prepared if args.action=="queue" else fetch_queue)(args)

if __name__=="__main__":
    main()
