"""Join archived routes to uncredited native IDs and recover original launch records in bulk."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import time
from urllib.parse import urlsplit

from lxml import html
from commoncrawl_index_ranges import read_range
from reconcile import replay
from warc_restore import clean, class_elements, original_metadata

HOST = "https://data.commoncrawl.org/"

def jsonlines(path):
    opener = gzip.open if path.suffix==".gz" else open
    with opener(path,"rt") as stream:
        yield from map(json.loads,stream)


def safe_route(value):
    parsed=urlsplit(value or "")
    pieces=parsed.path.strip("/").split("/")
    if parsed.hostname not in {"www.kickstarter.com","kickstarter.com"} or len(pieces)<3 or pieces[0]!="projects":
        return None
    suffix="/".join(pieces[3:])
    if suffix not in {"","rewards","description"}:
        return None
    return "/"+"/".join(pieces[:3]).casefold()


def original_project(data,page):
    try:
        most=original_metadata(data.decode("utf-8","replace"))
        if most.get("id") and most.get("launched_at") and most.get("name"):
            return most,"original_current_project"
    except (ValueError,TypeError):
        pass
    possible=[]
    for script in page.xpath('//script[@type="application/json" or @id="__NEXT_DATA__"]'):
        try:
            root=json.loads(script.text or "")
        except ValueError:
            continue
        pending=[root]
        while pending:
            item=pending.pop()
            if isinstance(item,dict):
                if ("id" in item and "name" in item and ("launchedAt" in item or "launched_at" in item)
                    and ("state" in item or "status" in item)):
                    possible.append(item)
                pending.extend(item.values())
            elif isinstance(item,list):
                pending.extend(item)
    return (possible[0],"original_project_hydration_json") if len(possible)==1 else (None,None)


def recover(capture):
    fname,position,length=capture["filename"],int(capture["offset"]),int(capture["length"])
    key={**capture,"source_url":HOST+fname}
    if not re.fullmatch(r"crawl-data/CC-MAIN-[0-9-]+/segments/[0-9.]+/warc/[A-Za-z0-9_.-]+[.]warc[.]gz",fname) or not 1<=length<=2_000_000:
        return {**key,"error":"unknown_warc_reference_or_size"}
    try:
        raw,_=read_range(HOST+fname,position,position+length-1)
        payload=gzip.decompress(raw)
        warc,split,message=payload.partition(b"\r\n\r\n")
        headers=dict(line.split(b":",1) for line in warc.splitlines()[1:] if b":" in line)
        headers={k.decode().casefold():v.strip().decode("utf-8","replace") for k,v in headers.items()}
        if not split or headers.get("warc-type")!="response":
            return {**key,"error":"not_original_response"}
        if safe_route(headers.get("warc-target-uri","").strip("<>"))!=capture["route"]:
            return {**key,"error":"warc_route_mismatch"}
        if re.sub(r"\D","",headers.get("warc-date",""))[:14]!=capture["timestamp"]:
            return {**key,"error":"warc_timestamp_mismatch"}
        message=message[:int(headers.get("content-length","0"))]
        http,split,data=message.partition(b"\r\n\r\n")
        if not split or not re.fullmatch(rb"HTTP/(?:1[.]0|1[.]1|2(?:[.]0)?) 200(?: .*)?",http.split(b"\r\n",1)[0]):
            return {**key,"error":"not_original_http_200"}
        if data[:2]==b"\x1f\x8b":
            data=gzip.decompress(data)
        page=html.fromstring(data,parser=html.HTMLParser(encoding="utf-8"))
        canon=[u for u in page.xpath('//link[@rel="canonical"]/@href') if safe_route(u)]
        if len(set(canon))!=1 or safe_route(canon[0])!=capture["route"]:
            return {**key,"error":"page_canonical_identity_missing"}
        meta,witness=original_project(data,page)
        if not meta:
            return {**key,"error":"missing_original_project_hydration"}
        native=int(meta["id"])
        if capture.get("frame_native_id") not in (None,native):
            return {**key,"error":"conflicting_native_id","other_native_id":native}
        launch=meta.get("launched_at") or meta.get("launchedAt")
        if str(launch).isdigit():
            launched=datetime.fromtimestamp(int(launch),timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        else:
            launched=datetime.fromisoformat(launch.replace("Z","+00:00")).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        state=(meta.get("state") or meta.get("status") or "").lower()
        if not "2010-01-01"<=launched<"2026-12-04" or re.sub(r"\D","",launched)>capture["timestamp"]:
            return {**key,"error":"outside_confirmed_launch_window","launch_utc":launched}
        if state not in {"live","successful","failed","canceled","cancelled","suspended","purged"}:
            return {**key,"error":"no_published_original_state","state":state}
        for node in page.xpath("//script|//style|//noscript"):
            node.drop_tree()
        storyn=[node for named in ("full-description","js-full-description") for node in class_elements(page,named)]
        storyn.extend(page.xpath('//*[@id="story"]//*[@data-test-id="story-content"] | //*[@id="about" and .//p]'))
        story=max((clean(n.text_content()) for n in storyn),key=len,default="")
        rewards=[clean(node.text_content()) for named in ("pledge__reward-description","NS-projects-reward") for node in class_elements(page,named)]
        category=meta.get("category") or {}
        return {**key,"platform":"Kickstarter","native_id":native,"launch_utc":launched,
                "launch_year":int(launched[:4]),"canonical_url":canon[0],"title":meta["name"],
                "blurb":meta.get("blurb") or meta.get("description") or "",
                "outcome_as_reported":state,"native_id_and_date_witness":witness,
                "source_category":category.get("slug") if isinstance(category,dict) else None,
                "story":story[:25000],"rewards":list(dict.fromkeys(r[:1000] for r in rewards if len(r)>20))[:100],
                "source_sha256":sha256(data).hexdigest(),
                "warc_record_id":headers.get("warc-record-id"),"payload_digest":headers.get("warc-payload-digest")}
    except (OSError,ValueError,KeyError,TypeError,RuntimeError,IndexError) as error:
        return {**key,"error":f"{type(error).__name__}: {error}"[:210]}


def make_queue(args):
    input_rows=defaultdict(list)
    for path in args.index.glob("*-captures.ndjson"):
        for record in jsonlines(path):
            if record["mime"]!="warc/revisit":
                input_rows[record["route"]].append(record)
    _,reviewed=replay(args.repo,args.previous)
    with gzip.open(args.local/"legacy-credited-native.json.gz","rt") as stream:
        historical={str(n) for n in json.load(stream)}
    historical.update(str(native) for platform,native in reviewed if platform=="Kickstarter")
    witnesses=defaultdict(set)
    for stock in args.frames:
        for record in jsonlines(stock):
            route=safe_route(record.get("canonical_url"))
            if route in input_rows:
                witnesses[route].add(record["native_id"])
    excluded=Counter()
    queue=[]
    for route,captures in input_rows.items():
        known=witnesses[route]
        if len(known)>1:
            excluded["known_route_conflict"]+=1
            continue
        if known and str(next(iter(known))) in historical:
            excluded["native_already_credited"]+=1
            continue
        best=max(captures,key=lambda r:(r["suffix"]=="description",
                                        r["collection"]<="CC-MAIN-2020-51",r["timestamp"]))
        queue.append({**best,"frame_native_id":next(iter(known),None)})
    queue.sort(key=lambda r:(not bool(r["frame_native_id"]),r["suffix"]!="description",
                             r["collection"]>"CC-MAIN-2020-51",r["route"]))
    with (args.local/"native-recovery-queue.ndjson").open("w") as stream:
        for row in queue:
            print(json.dumps(row,ensure_ascii=False),file=stream)
    audit={"unique_archive_routes":len(input_rows),"excluded_before_retrieval":dict(excluded),
           "queued_primary_routes":len(queue),
           "exact_residual_native_matches":sum(bool(r["frame_native_id"]) for r in queue),
           "queued_by_collection":dict(Counter(r["collection"] for r in queue))}
    (args.local/"native-queue-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
    print(audit,flush=True)


def retrieve(args):
    exact_cursor=args.local/"overlap-cursor.ndjson"
    queue=exact_cursor if exact_cursor.exists() else args.local/"native-recovery-queue.ndjson"
    rows=[row for row in list(jsonlines(queue))[args.start:args.stop] if not row.get("prior_range_source")]
    name=f"original-warcs-{args.start:05d}-{args.stop:05d}.ndjson"
    controls=[]
    wave_size=args.workers*6
    with ThreadPoolExecutor(max_workers=args.workers) as pool, (args.local/name).open("w") as stream:
        for index in range(0,len(rows),wave_size):
            if (args.local / "unfiltered-queue-paused").is_file():
                break
            if args.deadline and time.time() + 30 >= args.deadline:
                break
            wave=rows[index:index+wave_size]
            denied=0
            for row in pool.map(recover,wave):
                print(json.dumps(row,ensure_ascii=False),file=stream,flush=True)
                denied+=int((row.get("error") or "").startswith("HTTPError: HTTP Error 403"))
            controls.append({"first_position":args.start+index,"attempted":len(wave),"forbidden":denied})
            if len(wave)>=args.workers and len(wave)==denied:
                break
    (args.local/(name.replace(".ndjson","-transport.json"))).write_text(
        json.dumps({"waves":controls,"end_position_exclusive":args.start+sum(w["attempted"] for w in controls)},
                   indent=2)+"\n")
    stats=Counter(r.get("error") or ("rich_original" if len(r["story"])>=140 else "thin_original") for r in jsonlines(args.local/name))
    print(name,stats,flush=True)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("when",choices=("queue","retrieve"))
    cli.add_argument("--local",type=Path,required=True)
    cli.add_argument("--repo",type=Path)
    cli.add_argument("--previous",type=Path)
    cli.add_argument("--index",type=Path)
    cli.add_argument("--frames",nargs="*",type=Path)
    cli.add_argument("--start",type=int,default=0)
    cli.add_argument("--stop",type=int,default=60)
    cli.add_argument("--deadline",type=float,help="UTC epoch deadline for the original archive request window")
    cli.add_argument("--workers",type=int,default=10)
    inputs=cli.parse_args()
    (make_queue if inputs.when=="queue" else retrieve)(inputs)
