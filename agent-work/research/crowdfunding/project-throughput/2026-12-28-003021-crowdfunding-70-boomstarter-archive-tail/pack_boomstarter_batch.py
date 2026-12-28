"""Preserve original-source, adjudication and population evidence for the archived batch."""
from collections import Counter, defaultdict
from datetime import date
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
import sys

root=Path(sys.argv[1])
directory,previous,started,recorded=sys.argv[2:6]
old=json.loads(Path(previous).read_text())
qual=json.loads((root/"scope-qa.json").read_text())
screen=json.loads((root/"screen-audit.json").read_text())
prior_ref=Path(previous).relative_to("batch70/repo").as_posix()
base=old["platform_coverage"]
prior_boom=next(row for row in base if row["platform"]=="Boomstarter")
population_prior=prior_boom["minimum_known"]

def nd(name):
    with (root/name).open() as source:
        yield from map(json.loads,source)

def put(name,value):
    (root/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n")

def compact(row,fields):
    return {key:row[key] for key in fields if key in row}

def compress(prefix,rows,step):
    refs=[]
    for i in range(0,len(rows),step):
        name=f"{prefix}-{i:05d}.ndjson.gz"
        rows_text="".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows[i:i+step])
        (root/name).write_bytes(gzip.compress(rows_text.encode(),mtime=0))
        refs.append(directory+"/"+name)
    return refs

attempts=list(nd("frozen-results.ndjson"))
candidate_rows=list(nd("boom-native-provisional.ndjson"))
attempted={(r["route"],r["capture"]) for r in attempts}
assert len(attempts)==len(attempted)
queue=list(nd("boom-native-queue.ndjson"))
queue_keys={(r["route"],r["capture"]) for r in queue}
assert attempted<=queue_keys
assert all(not urlsplit(r["original_url"]).query and not urlsplit(r["original_url"]).fragment for r in queue)
assert all(not urlsplit(r.get(k, "")).query for r in attempts for k in ("original_url","archive_url","final_url"))
safety=json.loads((root/"archive-url-safety-audit.json").read_text())
accepted=list(nd("boomstarter-native-decisions.ndjson"))
assert len({r["native_id"] for r in accepted})==len(accepted)
accepted_ids={r["native_id"] for r in accepted}
held=[r for r in nd("boom-native-holds-full.ndjson") if r["native_id"] not in accepted_ids]
for row in candidate_rows:
    if row["native_id"] not in accepted_ids:
        held.append({**row,"reason":qual.get("manual_holds",{}).get(str(row["native_id"]),
                                               "held_by_historical_replay")})
witness_fields=("native_id","title","canonical_url","canonical_route","route","capture","archive_url","original_url",
                "source_sha256","source_bytes_examined","index_source","status","supporters","pledged_rub","goal_rub",
                "mode","timer_text","closing_text","outcome_evidence","public_state","positive_launch_witness","final_url",
                "observed_error","story_chars","seen_ids","amount_extraction_status")
attempt_refs=compress("native-attempt-ledger",[compact(r,witness_fields) for r in attempts],900)
hold_fields=("native_id","title","canonical_url","archive_url","source_sha256","reason","pitch")
held_refs=compress("original-campaign-holds",[compact(r,hold_fields) for r in held],1400)
queue_refs=compress("unattempted-native-captures",[r for r in queue if (r["route"],r["capture"]) not in attempted],2800)
source_control="agent-work/research/crowdfunding/project-throughput/2026-12-27-005108-crowdfunding-65/population-update.json"
baseline_min=2752
historical_failures={}
history_ref=None
if (root/"prior-failure-ledger.ndjson").exists():
    historical_failures={r["native_id"]:r for r in nd("prior-failure-ledger.ndjson")}
    history_ref=(root/"prior-failure-ledger-ref.txt").read_text().strip()
assert population_prior==baseline_min+len(historical_failures)
contradictory_ids={r["native_id"] for r in attempts if r.get("native_id") in historical_failures
  and (r.get("outcome_evidence")=="successful" or
       r.get("goal_rub") and r.get("pledged_rub") is not None and r["pledged_rub"]>=r["goal_rub"])}
if contradictory_ids:
    raise ValueError(f"{len(contradictory_ids)} previously disjoint native outcomes need source review")
def offer_key(row):
    title,pitch=(re.sub(r"[^\w]+"," ",(row.get(field) or "").casefold()).strip()
                 for field in ("title","pitch"))
    if len(title)>=10 and len(pitch)>=45:
        return sha256((title+"\n"+pitch).encode()).hexdigest()
    return row.get("offer_fingerprint")

ru_months={"января":1,"февраля":2,"марта":3,"апреля":4,"мая":5,"июня":6,
           "июля":7,"августа":8,"сентября":9,"октября":10,"ноября":11,"декабря":12}
def end_date(row):
    for text in row.get("timer_text",[]):
        m=re.fullmatch(r"Заверш[её]н[ао]?\s+(\d{1,2})\s+([а-яё]+)\s+(20\d{2})",text,re.I)
        if m and m[2].casefold() in ru_months:
            return date(int(m[3]),ru_months[m[2].casefold()],int(m[1]))
    return None

routes_before={r.get("canonical_route") or r["canonical_url"]:r for r in historical_failures.values()}
offers_before=defaultdict(list)
for row in historical_failures.values():
    if offer_key(row):
        offers_before[offer_key(row)].append(row)
pair_checks=[]
fails=[]
for row in nd("boom-native-explicit-failed.ndjson"):
    if row["native_id"] in historical_failures:
        continue
    known_route=routes_before.get(row.get("canonical_route") or row["canonical_url"])
    if known_route:
        pair_checks.append({"native_id":row["native_id"],"prior":known_route["native_id"],
                            "archive_url":row["archive_url"],"prior_archive_url":known_route["archive_url"],
                            "disposition":"held_different_native_id_same_published_route"})
        continue
    reliable=True
    for earlier in offers_before.get(offer_key(row),[]):
        end,earlier_end=end_date(row),end_date(earlier)
        separated=bool(end and earlier_end and abs((end-earlier_end).days)>60
                       and row.get("mode")==earlier.get("mode")=="deadline"
                       and row.get("pledged_rub")!=earlier.get("pledged_rub"))
        pair_checks.append({"native_id":row["native_id"],"prior":earlier["native_id"],"archive_url":row["archive_url"],
                            "prior_archive_url":earlier["archive_url"],"ended":str(end),"prior_ended":str(earlier_end),
                            "disposition":"separately_dated_native_launches" if separated else "held_exact_offer_identity"})
        reliable &= separated
    if not reliable:
        continue
    if row["outcome_evidence"]=="closed_fixed_goal_below_target":
        assert row["mode"]=="deadline" and 0<=row["pledged_rub"]<row["goal_rub"]
        assert end_date(row),row["native_id"]
    proof_fields=("native_id","title","canonical_url","canonical_route","archive_url","source_sha256","capture",
                  "supporters","pledged_rub","goal_rub","mode","timer_text","closing_text",
                  "outcome_evidence","public_state","positive_launch_witness","amount_extraction_status")
    fails.append({**compact(row,proof_fields),"offer_fingerprint":offer_key(row)})
put("cross-stage-population-review.json",{"checked_prior_non_success_ids":len(historical_failures),
                                         "archive_offer_or_route_matches":pair_checks})
assert len({r["native_id"] for r in fails})==len(fails)
failure_refs=compress("disjoint-below-goal-launches",fails,1100)
delta=len(fails)
if delta:
    put("population-update.json",{
        "adjustment":delta,
        "scope":"Boomstarter native campaigns in approved window. Existing first-party success-count lower bound plus named fixed-deadline launches with terminal results below their funding goal.",
        "platforms":{"Boomstarter":{"previous_minimum":population_prior,"new_minimum":population_prior+delta,
            "successful_baseline_reference":source_control,"successful_baseline_floor":baseline_min,
            "prior_disjoint_non_success_ref":history_ref,
            "added_native_ledger_refs":failure_refs,"new_unique_terminal_below_goal":delta,
            "cross_stage_alias_and_offer_check":directory+"/cross-stage-population-review.json",
            "outcome_confirmation_rule":"First-party captured final status explicitly unsuccessful, or fixed deadline mode with platform-rendered dated completion and final pledged total strictly below displayed goal. Conflicting success or at-target archived observations held. Native campaign IDs, not creator IDs.",
            "outcome_rule_sources":[
                "https://biz360.ru/materials/gde-vzyat-deneg-na-startap-kak-rabotaet-platforma-boomstarter/",
                "https://vc.ru/flood/15817-boomstarter-infinity",
                "https://1economic.ru/lib/124701"],
            "scope_note":"The prior 2,752-project population source counts successful campaigns. The named non-success campaigns are disjoint by outcome; zero backers were only counted when the native page independently proved the published dated final below-goal status."}}
    })
diag=Counter(r.get("observed_error","") for r in attempts if r["status"]=="retrieval_failed")
put("native-archive-cursor.json",{
    "queued_routes":len(queue),"distinct_capture_pairs_attempted":len(attempts),"remaining_routes":len(queue)-len(attempted),
    "unfinished_queue_refs":queue_refs,"archive_attempt_refs":attempt_refs,"unresolved_native_scope_refs":held_refs,
    "transport_failures":dict(diag),"terminal_below_goal_population_refs":failure_refs,
    "source_scope_pending":dict(Counter(r["reason"] for r in held)),"numeric_native_launches_observed_in_batch":screen["native_launch_proved"],
    "confirmed_new_scope_verdicts":len(accepted),
    "manual_original_campaign_decisions":screen["manual_primary_adjudications"],
    "candidate_material_ref":directory+"/material-verified-candidates.json",
    "query_safety_audit":directory+"/archive-url-safety-audit.json",
    "source_candidate_preflight_ref":directory+"/alternative-catalogue-probes.json",
    "note":"Queued paths are archive locators. Different historical addresses can resolve to the same native campaign."
})
outcome_sources=[json.loads((root/"boom-native-index-transport.json").read_text())]
inputs={"previous":prior_ref,"primary_archive_indexes":outcome_sources[0],"frozen_source_archive_refs":attempt_refs,
        "index_program":directory+"/native_boomstarter.py","source_screen_program":directory+"/screen_boomstarter_native.py",
        "capture_program_used":directory+"/native_boomstarter_queried.py",
        "terminal_archive_layout_normalizer":directory+"/freeze_native_results.py",
        "prior_tracker_alias_evidence":directory+"/previous-tracker-boom-routes.ndjson.gz",
        "exact_creator_offer_rules":directory+"/explicit_original_offer.py",
        "manual_borderline_review":directory+"/review_borderlines.py",
        "initial_queue_ref":prior_ref.rsplit("/",1)[0]+"/native-archive-cursor.json",
        "local_queue_sha256":sha256((root/"boom-native-queue.ndjson").read_bytes()).hexdigest(),
        "capture_evidence_baseline":directory+"/native-archive-cursor.json",
        "queue_safety_ref":directory+"/archive-url-safety-audit.json",
        "alternative_catalogue_probe":directory+"/alternative-catalogue-probes.json",
        "historical_non_success_replay_ref":history_ref}
put("inputs.json",inputs)
remaining=len(queue)-len(attempted)
if remaining:
    cont=(f"Continue the queued first-party Boomstarter archive pass. {remaining} original campaign addresses "
          "remain unattempted in the exact cursor. Use the same native identity and population set difference before counting.")
else:
    cont=("The stored query-free Boomstarter queue is exhausted. For further Boomstarter work, match fresh "
          "original offers or genuinely different archived snapshots to held native campaign IDs. Prioritize a "
          "larger stocked corpus if it offers more verdicts than that targeted archive recovery.")
put("method.json",{"method_audit":{"Boomstarter":"Independently attest native campaign ID, original scoped launch, and explicit creator-funded work. Reject identity conflicts and hold topical cases until source evidence settles them.",
                  "Population":"Named final below-goal deadline projects are disjoint from the cited historical successful count. No arithmetic uses the size of the CDX address index."},
 "updates":{"boomstarter":{"next":cont,"native_archive_cursor":directory+"/native-archive-cursor.json",
                          "native_archive_screen_ref":directory+"/screen-audit.json",
                          "terminal_non_success_new_refs":failure_refs},
            "v8":{"boomstarter_scope_evidence_ref":directory+"/material-verified-candidates.json",
                  "previous_boomstarter_scope_evidence_ref":prior_ref.rsplit("/",1)[0]+"/material-verified-candidates.json"}}})
put("material-checks.json",{"manual_source_checks_ref":directory+"/material-verified-candidates.json",
                           "scope_quality_review_ref":directory+"/scope-qa.json",
                           "population_adjustment":delta,"population_source_ref":directory+"/population-update.json" if delta else source_control,
                           "new_confirmed_hexcrawl_signals":0,"ranking_gate":"waiting_for_verified_coverage_threshold"})
put("end-of-stage.json",{"status":"checkpoint_saved_target_pending","run_id":directory.split("/")[-1],
 "stage":"crowdfunding_70_boomstarter_native","started_at":started,"recorded_at":recorded,"previous_checkpoint":prior_ref,
 "last_successful_step":"Native archive campaign identities, original offers and final below-goal outcomes checked, deduplicated and preserved.",
 "failed_operation":{"tool":"HTTPS archival read","action":"Read exact original archived campaign pages","locator":"Boomstarter campaign URLs in native-archive-cursor.json"},
 "observed_error":dict(diag),"cause_status":"unknown" if diag else "not_applicable",
 "safety_review_event":safety.get("automatic_review_event"),
 "stop_reason":"Completed the stored native archive tranche and preserved the residual status.",
 "resume":cont,"needs_owner_action":False,"saved_results":[directory+"/summary.json",directory+"/report.md",
                                                        directory+"/native-archive-cursor.json"]})
def n(value):
    return f"{value:,}".replace(",","\u202f")
story=[
 f"В архиве оригинальных страниц Boomstarter проверены {n(len(attempts))} адресов. Установлено {n(screen['native_launch_proved'])} уникальных запусков по нативным ID. В счётчик разобранных вошло {n(len(accepted))} кампаний с подтверждённым предметом сбора. [Курсор и доказательства](native-archive-cursor.json).",
 f"В известный объём добавлены {n(delta)} кампаний с подтверждённым неуспешным исходом. Прежняя нижняя граница Boomstarter включала только успешные кампании. По каждому нативному ID сохранены статус площадки или окончательные суммы и фиксированная цель. [Сверка знаменателя](population-update.json)." if delta else "Знаменатель сохранён по предыдущим доказательствам.",
 "Два сбора Witches of Dune / «Ведьмы Дюны» разделены по нативным ID, датам завершения и суммам. Оба финансировали компьютерную игру. «Земля Вечных» и «Гидрофилия» описывают локальную настольную партию. [Проверка форматов](material-verified-candidates.json).",
 f"В сохранённой очереди ещё {n(remaining)} архивных адресов. [Точное продолжение](native-archive-cursor.json)." if remaining else "Сохранённая очередь Boomstarter пройдена. Неразрешённые кампании и ошибки чтения перечислены в отдельных списках. [Курсор](native-archive-cursor.json).",
]
(root/"story-report.txt").write_text("\n\n".join(story)+"\n")
put("archive-publication-extra.json",{"gzip_refs":[*attempt_refs,*held_refs,*queue_refs,*failure_refs]})
