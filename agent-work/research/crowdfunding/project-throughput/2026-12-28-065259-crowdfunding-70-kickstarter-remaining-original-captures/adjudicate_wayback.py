"""Reconcile Kickstarter archive outcomes and apply both full-story and delivered-offer rules."""
from collections import Counter, defaultdict
from datetime import datetime
import gzip
import json
from pathlib import Path
import random
import re
import sys
from urllib.parse import urlsplit

from review_warc import classify
from warc_delivery_evidence import verdict
from reconcile import read, replay
from original_deliverables import direct_creator_verdict
from delivery_identity import full_delivery_verdict
from creator_platform import digital_delivery_verdict
from creator_closed_table_game import closed_table_game_verdict
from creator_hardware_offers import physical_delivery_verdict
from native_reward_boundaries import wanted_decision
from creator_scoped_formats import capture_verdict
from dedicated_offer import dedicated_offer, executable_delivery
from original_specific_work import original_specific_work
from screen_archived_reward_products import reward_scope_verdict

INLINE_LINK=re.compile(r"https?://[^\s]+",re.I)
OFFER_CONFLICT=re.compile(r"\binteractive\s+(?:animation|(?:graphic\s+)?novel|storytelling|book|film)\b|"
                          r"\b(?:book|movie|film)\s*(?:,|and|or|\+)\s*(?:a\s+)?(?:movie\s*,\s*(?:or\s+)?(?:a\s+)?)?game\b",re.I)

NAMED_RPG_SCOPE=re.compile(
    r"\b(?:table[ -]top (?:role[ -]?playing|rpg)|role[ -]?playing (?:game|system|rulebook)|"
    r"role[ -]?playing(?: game)? core rulebook|rules[ -]lite[^.!?]{0,48}(?:game|rpg)|"
    r"(?:game|dungeon) master.s (?:guide|rulebook)|rpg core (?:rules|rulebook)|"
    r"hex[ -]?(?:crawl\w*|map\w*|grid\w*))\b",re.I)

def public_excerpt(value):
    return INLINE_LINK.sub("[included URL omitted]",value) if isinstance(value,str) else value

def clean_decision(decision):
    for field in ("title","offer_evidence","reward_evidence","offered_object","reward_detail",
                  "production_detail","source_fact","scope_explanation"):
        if field in decision:
            decision[field]=public_excerpt(decision[field])
    return decision

repo, folder, base = map(Path, sys.argv[1:4])
root = repo/"agent-work/research/crowdfunding/project-throughput"
base_population=json.loads((root/"2026-12-20-172507-launch-summary.json").read_text())
known={year:set() for year in range(2010,2026)}
for year,population in known.items():
    for path in root.glob(f"*/ks-*-{year}.tsv.gz"):
        population.update(int(line.split("\t",1)[0]) for line in gzip.open(path,"rt"))
    assert len(population)==base_population["kickstarter"]["years"][str(year)]["observed_unique"]
census={2010,2011,2012,2016} # Earliest supplemental counts include non-stocked IDs.
supplement_refs=[
    *sorted((root/"2026-12-28-063013-crowdfunding-70-kickstarter-retained-archive").glob("population-novel-*.ndjson.gz")),
    *sorted((root/"2026-12-28-060936-crowdfunding-70-kickstarter-original-native-index").glob("population-novel-*.ndjson.gz")),
    *sorted((root/"2026-12-28-055330-crowdfunding-70-kickstarter-2010-2018-native-archive").glob("population-novel-*.ndjson.gz")),
    root/"2026-12-25-082912-crowdfunding-60/known-launches-kickstarter-2025.ndjson",
    *sorted((root/"2026-12-27-115105-crowdfunding-70").glob("kickstarter-native-population-*.json.gz")),
    root/"2026-12-28-004828-crowdfunding-70-kickstarter-wayback/population-novel-00000.ndjson.gz",
    *sorted((root/"2026-12-28-020033-crowdfunding-70-kickstarter-description-archive").glob("population-novel-*.ndjson.gz")),
    *sorted((root/"2026-12-28-023410-crowdfunding-70-kickstarter-archive-tail").glob("population-novel-*.ndjson.gz")),
    *sorted((root/"2026-12-28-013030-crowdfunding-70-kickstarter-archive-continuation").glob("population-novel-*.ndjson.gz")),
]
supplement_routes=defaultdict(set)
for path in supplement_refs:
    for row in read(path):
        year=int(row["launch_utc"][:4])
        if year not in known:
            continue
        known[year].add(row["native_id"])
        supplement_routes[urlsplit(row["canonical_url"]).path.rstrip("/")].add(row["native_id"])

legacy=set(json.load(gzip.open(folder/"legacy-credited-native.json.gz","rt")))
_,counted=replay(repo,base)
decided_before=legacy | {native for platform,native in counted if platform=="Kickstarter"}
sources=defaultdict(list)
transport=Counter()
queue=list(map(json.loads,(folder/"archive-queue.ndjson").open()))
for dataset in ("pilot-results.ndjson","strict-results.ndjson","retrieved-results.ndjson",
                "parser-recovery-results.ndjson"):
    file=folder/dataset
    if not file.exists():
        continue
    for line in file.open():
        if not line.endswith("\n"):
            continue
        row=json.loads(line)
        transport[row.get("error","native_page")]+=1
        if row.get("error"):
            continue
        sources[row["native_id"]].append(row)

manual_path=folder/"regional-review.json"
manual=json.loads(manual_path.read_text()) if manual_path.exists() else {}
manual_holds=manual.get("scope_holds_by_id",{})
manual_scope=manual.get("non_target_scope_by_id",{})
manual_include=manual.get("included_relevant_offer_by_id",{})
manual_existing=manual.get("already_documented_relevant_offers_by_id",{})
regional_pending={r["native_id"] for r in manual.get("regional_positive_candidates_pending",[])}
by_rule=defaultdict(list)
verdicts=[]
holds=[]
population=[]
reason_counts=Counter()
route_conflicts=defaultdict(set)
for native, observations in sources.items():
    for item in observations:
        route_conflicts[urlsplit(item["canonical_url"]).path.rstrip("/")].add(native)
for native,observations in sources.items():
    unique={}
    for item in observations:
        key=(item["archive_url"],item["source_sha256"])
        prior=unique.get(key)
        if prior is None or (len(item["story"]),len(item["rewards"]))>(len(prior["story"]),len(prior["rewards"])):
            unique[key]=item
    observations=list(unique.values())
    if native in decided_before or (native == 1263995482 and str(native) in manual_existing):
        reason_counts["prior_verdict"]+=1
        continue
    dates={r["launch_utc"] for r in observations}
    routes={urlsplit(r["canonical_url"]).path.rstrip("/") for r in observations}
    chosen=max(observations,key=lambda r: (len(r["story"]), len(r["rewards"]),len(r["blurb"])))
    locator={k:chosen[k] for k in ("native_id","title","launch_utc","canonical_url","archive_url","source_sha256")}
    year=chosen["launch_year"]
    other_year_ids=any(native in natives for y,natives in known.items() if y!=year)
    reason=None
    if any(urlsplit(row["canonical_url"]).path.rstrip("/") !=
           urlsplit(row["original_url"]).path.rstrip("/").removesuffix("/description") for row in observations):
        reason="redirect_changed_original_campaign_route"
    elif (len(dates)!=1 or len(routes)!=1 or other_year_ids or
        any((route_conflicts[route] | supplement_routes.get(route,set())) != {native} for route in routes)):
        reason="identity_route_or_launch_date_conflict"
    elif year not in known:
        reason="additional_launch_year_outside_replayed_population_slice"
    elif native not in known[year]:
        if year in census:
            reason="held_pending_named_historical_census_membership"
        else:
            population.append({**locator,"platform":"Kickstarter","source_state":chosen["outcome_as_reported"]})
    if not reason:
        if manual_reason:=manual_holds.get(str(native)):
            reason=manual_reason
        elif judgement:=manual_include.get(str(native)):
            source=next((r for r in observations if r["archive_url"]==judgement["source"]),None)
            if source:
                scoped={k:v for k,v in source.items() if k not in {"blurb","story","rewards"}}
                verdicts.append(clean_decision({**scoped,"status":"included_verified_original_regional_hex_offer",
                                                **judgement}))
                continue
        elif judgement:=manual_scope.get(str(native)):
            source=next((r for r in observations if r["archive_url"]==judgement["source"]),None)
            if source:
                scoped={k:v for k,v in source.items() if k not in {"blurb","story","rewards"}}
                verdicts.append(clean_decision({**scoped,"status":"excluded_verified_original_funded_offer",
                                                 **judgement}))
                continue
        elif native in regional_pending:
            reason="regional_map_or_exploration_witness_requires_primary_review"
    if not reason and any(NAMED_RPG_SCOPE.search(r["title"]+" "+r["blurb"]+" "+r["story"][:1200])
                         for r in observations):
        reason="explicit_roleplaying_or_hex_offer_requires_primary_scope_review"
    if not reason and any(OFFER_CONFLICT.search(r["title"]+" "+r["blurb"]+" "+r["story"][:900]) for r in observations):
        reason="mixed_or_interactive_creator_format_requires_scope_confirmation"
    if not reason:
        sources_text=set((r["blurb"],r["story"],tuple(r["rewards"])) for r in observations)
        result=[]
        for observation in observations:
            decision=verdict(observation) or classify(observation)
            if not decision.get("status"):
                decision=full_delivery_verdict(observation) or direct_creator_verdict(observation) or digital_delivery_verdict(observation) or closed_table_game_verdict(observation) or physical_delivery_verdict(observation) or decision
            if re.search(r"\b(?:isn.t|wasn.t|not) (?:just |another |your typical |your average )", decision.get("offer_evidence") or "",re.I):
                decision={}
            if not decision.get("status"):
                decision=wanted_decision(observation) or decision
            if not decision.get("status"):
                confirmed=capture_verdict(observation) or executable_delivery(observation) or dedicated_offer(observation) or reward_scope_verdict(observation) or original_specific_work(observation)
                if confirmed:
                    evidence={key:value for key,value in observation.items() if key not in {"blurb","story","rewards"}}
                    decision={**evidence,**confirmed,"status":"excluded_verified_original_funded_offer"}
            if (decision.get("rule") in {"named_delivery_linear_music_recording","same_reading_format_in_launch_offer_and_pledge"}
                and (specific:=original_specific_work(observation))):
                evidence={key:value for key,value in observation.items() if key not in {"blurb","story","rewards"}}
                decision={**evidence,**specific,"status":"excluded_verified_original_funded_offer"}
            if decision.get("status"):
                result.append(decision)
        if result and (len(sources_text)==1 or len(result)==len(observations)):
            decision=clean_decision(result[0])
            rule=decision.get("rule") or decision["rule_id"]
            by_rule[rule].append({**locator,"rule":rule,
                "terms":decision.get("evidence_terms",[]),
                "offer":decision.get("offer_evidence") or decision.get("offered_object"),
                "delivery":(decision.get("reward_evidence") or decision.get("reward_detail")
                    or decision.get("production_detail")),
                "additional_witness_field":decision.get("secondary_witness_field")})
            verdicts.append(decision)
            continue
        reason="offer_not_resolved_by_original_story_or_reward" if not result else "alternate_creator_capture_needs_review"
    holds.append({**locator,"pitch":public_excerpt(chosen["blurb"]),"reason":reason,
                  "available_creator_story_chars":len(chosen["story"]),"native_reward_descriptions":len(chosen["rewards"])})
    reason_counts[reason]+=1

# Produce compact proof of each attempted source and an exact unopened cursor.
keys=("native_id","title","launch_utc","canonical_url","archive_url","source_sha256",
      "frame_native_id","capture","original_url","index_file","native_id_and_date_witness","native_identity_mode","final_url",
      "identity_inventory_witness","expected_capture_sha256","error")
attempts=[]
attempted_keys=set()
for dataset in ("pilot-results.ndjson","strict-results.ndjson","retrieved-results.ndjson"):
    file=folder/dataset
    if not file.exists():
        continue
    for line in file.open():
        if line.endswith("\n"):
            row=json.loads(line)
            attempted_keys.add((row["capture"],row["original_url"]))
            attempts.append({k:row[k] for k in keys if k in row})
untouched=[r for r in queue if (r["capture"],r["original_url"]) not in attempted_keys]
files={"source-attempts.ndjson":attempts,"untouched-captures.ndjson":untouched,
       "kickstarter-wayback-decisions.ndjson":verdicts,"kickstarter-wayback-holds.ndjson":holds,
       "population-novel.ndjson":population}
for name,rows in files.items():
    with (folder/name).open("w") as file:
        for row in rows:
            print(json.dumps(row,ensure_ascii=False),file=file)
rng=random.Random(631)
audit={"queue_size":len(queue),"transport":dict(transport),"native_projects_after_fetch":len(sources),
       "held_or_prior_by_reason":dict(reason_counts),"population_novel":len(population),
       "counts_by_rule":{k:len(v) for k,v in by_rule.items()},
       "quality_sample_by_rule":{k:rng.sample(v,min(len(v),7)) for k,v in by_rule.items()}}
(folder/"archive-scope-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
print(json.dumps({k:v for k,v in audit.items() if k!="quality_sample_by_rule"},ensure_ascii=False))
