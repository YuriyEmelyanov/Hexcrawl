"""Credit defensible primary WARC decisions and keep population additions separate."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
import gzip
from hashlib import file_digest
import json
from pathlib import Path
import random
import re
from urllib.parse import urlsplit

from creator_closed_table_game import closed_table_game_verdict
from creator_hardware_offers import physical_delivery_verdict
from creator_platform import digital_delivery_verdict
from creator_scoped_formats import capture_verdict
from dedicated_offer import dedicated_offer, executable_delivery
from delivery_identity import full_delivery_verdict
from inventory_retained_creator_stories import known_inventory
from native_reward_boundaries import wanted_decision
from original_deliverables import direct_creator_verdict
from reconcile import replay
from closed_delivered_modes import exact_mode
from physical_accessory_boundaries import bound_accessory
from stocked_physical_products import fixed_product
from original_executable_pledge import executable_pledge
from specific_manufactured_offers import manufactured_offer
from printed_play_components import printed_play
from brief_offer_witnesses import brief_offer
from authored_production_and_promise import decide as authored_promise
from explicit_campaign_expense import expense
from original_product_identity import select as identified_product
from positive_scope_formats import match as corroborated_offer
from review_warc import classify
from reward_bound_uses import use as specific_reward_use
from warc_delivery_evidence import verdict


RPG_SIGNAL=re.compile(
    r"\b(?:hex[ -]?(?:crawl|tures?|map|plor)\w*|hexagon\w*|dungeons?\s*(?:&|and)\s*dragons?|"
    r"regional (?:hex )?map|travel procedure|overland encounters?|regional hex|"
    r"rollenspiel|juego de rol|jeu de r[oô]le|"
    r"table.?top role.play\w*|game.?master|encounter tables?|campaign guide|"
    r"world.?builder|point.?crawl|ttrpg|rpg setting|adventur\w* module|hexcraw\w*)\b",re.I)
MIXED=re.compile(
    r"\b(?:interactive\s+(?:animation|(?:graphic\s+)?novel|storytelling|book|film)|"
    r"(?:book|movie|film)\s*(?:,|and|or|\+)\s*(?:a\s+)?game|"
    r"relaunch\w*|earlier kickstarter|one more kickstarter|our previous campaign|"
    r"not just a board game|part board game)\b",re.I)
HTTPS=re.compile(r"https?://\S+",re.I)
HEX_TERMS=re.compile(r"\b(?:hex\s?crawl|hexplor|hex(?:agonal)?(?:\s+grid|\s+map)|overland encounters?|point crawl)\w*\b",re.I)


def clean(text,n=400):
    return HTTPS.sub("[source URL omitted]",text)[:n] if isinstance(text,str) else text


def archive_key(row):
    return row["filename"],str(row["offset"]),str(row["length"])


def evidence(row):
    fields=("platform","native_id","title","launch_utc","canonical_url","source_url","source_sha256",
            "filename","offset","length","timestamp","digest","warc_record_id","payload_digest",
            "collection","cdx_member","cdx_member_row","cdx_member_offset","cdx_member_size",
            "native_id_and_date_witness","outcome_as_reported","source_category","route","suffix")
    return {key:row.get(key) for key in fields}


def choose(row):
    primary=" ".join((row["title"],row["blurb"],row["story"]," ".join(row["rewards"])))
    if MIXED.search(primary):
        return None
    if exact_pledge:=executable_pledge(row):
        return exact_pledge
    if executable:=exact_mode(row):
        return executable
    if accessory:=bound_accessory(row):
        return accessory
    if RPG_SIGNAL.search(primary):
        return None
    if brief:=brief_offer(row):
        return brief
    if printed:=printed_play(row):
        return printed
    if physical:=manufactured_offer(row):
        return physical
    if verified_reward:=specific_reward_use(row):
        return verified_reward
    if len(row["story"])<150 and not row["rewards"]:
        return None
    for scorer in (verdict,classify, full_delivery_verdict,direct_creator_verdict,
                   digital_delivery_verdict,closed_table_game_verdict,physical_delivery_verdict,
                   wanted_decision,capture_verdict,executable_delivery,dedicated_offer):
        decision=scorer(row)
        if not decision:
            continue
        if not decision.get("status") and scorer not in (capture_verdict,executable_delivery,dedicated_offer):
            continue
        rule=decision.get("rule") or decision.get("rule_id")
        if not rule:
            continue
        materials={}
        for k in ("offer_evidence","reward_evidence","offered_object","reward_detail",
                  "production_detail","source_fact","scope_explanation","evidence_terms",
                  "source_excerpt","reward_match","format_match","basis"):
            if decision.get(k):
                materials[k]=clean(decision[k])
        if not materials:
            continue
        return {"rule":rule,"verdict":"excluded","scope_evidence":materials}
    return (corroborated_offer(row) or identified_product(row) or expense(row)
            or fixed_product(row) or authored_promise(row))


def classify_versions(versions):
    return [choose(version) for version in versions]


def commit_verdicts(candidates, classified, manual, decisions, holds):
    for (source,row,versions), excluded in zip(candidates,classified,strict=True):
        native=str(row["native_id"])
        if all(excluded) and native not in manual:
            decisions.append({**source,**excluded[versions.index(row)]})
        else:
            holds.append({**source,"reason":manual.get(native) or "original_scope_needs_verification",
                          "original_story_chars":len(row["story"]),"native_reward_descriptions":len(row["rewards"])})


def main(args):
    with gzip.open(args.local/"legacy-credited-native.json.gz","rt") as source:
        previously_credited={str(n) for n in json.load(source)}
    cache_path=args.local/"prior-replay-cache.json.gz"
    cache=None
    if cache_path.exists() and (args.local/"stage-config.json").exists():
        stage=json.loads((args.local/"stage-config.json").read_text())
        with gzip.open(cache_path,"rt") as source:
            candidate=json.load(source)
        if candidate["previous"]==args.previous.as_posix() and candidate["base"]==stage["base"]:
            cache=candidate
    if cache:
        reviewed=cache["native_keys"]
        census={year:set(values) for year,values in cache["named_population"].items()}
    else:
        _,reviewed=replay(args.repo,args.previous)
        census=known_inventory(args.repo,args.previous)
    previously_credited.update(str(n) for p,n in reviewed if p=="Kickstarter")
    matched=defaultdict(list)
    by_route=defaultdict(set)
    transport=Counter()
    sources={}
    archive_yield=defaultdict(Counter)
    archive_yield_by_suffix=defaultdict(lambda: defaultdict(Counter))
    overlap={}
    overlap_path=args.local/"overlap-cursor.ndjson"
    if overlap_path.exists():
        for row in map(json.loads,overlap_path.open()):
            if row.get("prior_range_source"):
                overlap[archive_key(row)]=row["prior_range_source"]
    crosswalk_path=args.local/"stock-route-crosswalk.json"
    crosswalk=json.loads(crosswalk_path.read_text()) if crosswalk_path.exists() else {}
    attempts=[]
    for path in sorted(args.local.glob("original-warcs-*.ndjson")):
        with path.open("rb") as stream:
            sources[path.name]={"sha256":file_digest(stream,"sha256").hexdigest(),"rows":0}
        for line in path.open():
            if not line.endswith("\n"):
                continue
            row=json.loads(line)
            sources[path.name]["rows"]+=1
            base={k:row.get(k) for k in ("title","native_id","frame_native_id","launch_utc","route","filename","offset","length","source_url","timestamp","source_sha256","cdx_member","digest","error")}
            collection = row["collection"]
            for counts in (archive_yield[collection], archive_yield_by_suffix[collection][row["suffix"] or "root"]):
                counts["archive_requests"] += 1
                if row.get("error"):
                    counts["request_errors"] += 1
                else:
                    counts["verified_native_launches"] += 1
                    if len(row["story"]) >= 150:
                        counts["creator_story_ge_150_chars"] += 1
            seen_source=overlap.get(archive_key(row))
            if seen_source:
                base["historical_attempt"]=seen_source
            if row.get("error"):
                transport[row["error"]]+=1
            elif seen_source:
                transport["identical_archived_range_already_attempted"]+=1
            else:
                transport["native_verified"]+=1
                native=str(row["native_id"])
                by_route[row["route"]].add(native)
                matched[native].append(row)
                base.update(original_story_chars=len(row["story"]),reward_count=len(row["rewards"]))
            attempts.append(base)
    audits=Counter()
    candidates,holds,decisions,new=[],[],[],[]
    manual={}
    if (args.local/"manual-bulk-holds.json").exists():
        manual=json.loads((args.local/"manual-bulk-holds.json").read_text())
    candidates_for_decision=[]
    for native,versions in matched.items():
        row=max(versions,key=lambda r:(len(r["story"]),len(r["rewards"])))
        source=evidence(row)
        year=row["launch_utc"][:4]
        if native in previously_credited:
            audits["previously_credited_native"]+=1
            continue
        if len({(r["route"],r["launch_utc"]) for r in versions})!=1 or by_route[row["route"]]!={native}:
            holds.append({**source,"reason":"native_route_or_launch_date_conflict"})
            continue
        mapped=crosswalk.get(row["route"],{})
        native_hints={str(hint) for hint in (row.get("frame_native_id"),mapped.get("native_id")) if hint}
        if mapped.get("status")=="native_route_conflict" or native_hints-{native}:
            holds.append({**source,"reason":"conflicting_verified_or_expected_native_route"})
            continue
        if row["title"].strip().casefold() in {"none","null","untitled","unnamed",""}:
            holds.append({**source,"reason":"placeholder_original_title_requires_independent_confirmation"})
            continue
        if native not in census.get(year,set()):
            if any(native in ids for y,ids in census.items() if y!=year):
                holds.append({**source,"reason":"native_in_different_historic_launch_year"})
                continue
            if year in {"2010","2011","2012","2016"}:
                holds.append({**source,"reason":"unknown_named_membership_in_earliest_census_supplement"})
                continue
            new.append(source)
        clue=HEX_TERMS.search(" ".join((row["blurb"],row["story"]," ".join(row["rewards"]))))
        if clue:
            candidates.append({**source,"scope_token":clue.group(),
                               "witness":clean(clue.string[max(0,clue.start()-95):clue.end()+95])})
        candidates_for_decision.append((source, row, versions))
    batches = [versions for _, _, versions in candidates_for_decision]
    if args.workers==1:
        classified=map(classify_versions,batches)
        commit_verdicts(candidates_for_decision,classified,manual,decisions,holds)
    else:
        with ProcessPoolExecutor(max_workers=args.workers) as pool:
            classified=pool.map(classify_versions,batches,chunksize=5)
            commit_verdicts(candidates_for_decision,classified,manual,decisions,holds)
    for name,rows in [("warc-source-attempts",attempts),("kickstarter-bulk-decisions",decisions),
                      ("kickstarter-bulk-open-holds",holds),("regional-candidate-triage",candidates),
                      ("population-novel",new)]:
        with (args.local/(name+".ndjson")).open("w") as stream:
            for row in rows:
                print(json.dumps(row,ensure_ascii=False),file=stream)
    grouped=defaultdict(list)
    for row in decisions:
        grouped[row["rule"]].append(row)
    rng=random.Random(920)
    summary={"sources":sources,"transport":dict(transport),"decisions":len(decisions),"holds":len(holds),
             "held_regional_candidates":len(candidates),"new_named_launches":len(new),
             "by_collection":{key:dict(value) for key,value in sorted(archive_yield.items())},
             "by_collection_suffix":{key:dict(sorted(values.items())) for key,values in sorted(archive_yield_by_suffix.items())},
             "audits":dict(audits),"rules":{k:len(v) for k,v in grouped.items()},
             "samples":{k:rng.sample(v,min(5,len(v))) for k,v in grouped.items()}}
    (args.local/"bulk-screen-audit.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n")
    print({k:v for k,v in summary.items() if k not in ("samples","rules")},flush=True)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo",type=Path)
    cli.add_argument("previous",type=Path)
    cli.add_argument("local",type=Path)
    cli.add_argument("--workers",type=int,default=5)
    main(cli.parse_args())
