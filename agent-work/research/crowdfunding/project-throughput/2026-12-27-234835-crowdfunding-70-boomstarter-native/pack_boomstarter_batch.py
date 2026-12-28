"""Preserve original-source, adjudication and population evidence for the archived batch."""
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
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
                "observed_error","story_chars","seen_ids")
attempt_refs=compress("native-attempt-ledger",[compact(r,witness_fields) for r in attempts],900)
held_refs=compress("original-campaign-holds",[compact(r,witness_fields+("reason","pitch")) for r in held],950)
queue_refs=compress("unattempted-native-captures",[r for r in queue if (r["route"],r["capture"]) not in attempted],2800)
source_control="agent-work/research/crowdfunding/project-throughput/2026-12-27-005108-crowdfunding-65/population-update.json"
baseline_min=2752
historical_failures={}
history_ref=None
if (root/"prior-failure-ledger.ndjson").exists():
    historical_failures={r["native_id"]:r for r in nd("prior-failure-ledger.ndjson")}
    history_ref=(root/"prior-failure-ledger-ref.txt").read_text().strip()
assert population_prior==baseline_min+len(historical_failures)
fails=[]
for row in nd("boom-native-explicit-failed.ndjson"):
    if row["native_id"] in historical_failures:
        continue
    if row["outcome_evidence"]=="closed_fixed_goal_below_target":
        assert row["mode"]=="deadline" and 0<=row["pledged_rub"]<row["goal_rub"]
        assert any(re.fullmatch(r"Заверш[её]н[ао]?\s+\d{1,2}\s+[а-яё]+\s+20\d{2}", v,re.I)
                   for v in row["timer_text"]),row["native_id"]
    fails.append(compact(row,witness_fields+("pitch",)))
assert len({r["native_id"] for r in fails})==len(fails)
failure_refs=compress("disjoint-below-goal-launches",fails,650)
delta=len(fails)
if delta:
    put("population-update.json",{
        "adjustment":delta,
        "scope":"Boomstarter native campaigns in approved window. Existing first-party success-count lower bound plus named fixed-deadline launches with terminal results below their funding goal.",
        "platforms":{"Boomstarter":{"previous_minimum":population_prior,"new_minimum":population_prior+delta,
            "successful_baseline_reference":source_control,"successful_baseline_floor":baseline_min,
            "prior_disjoint_non_success_ref":history_ref,
            "added_native_ledger_refs":failure_refs,"new_unique_terminal_below_goal":delta,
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
    "source_scope_pending":screen["holds"],"numeric_native_launches_observed_in_batch":screen["native_launch_proved"],
    "confirmed_new_scope_verdicts":len(accepted),"candidate_material_ref":directory+"/material-verified-candidates.json",
    "note":"Queued paths are archive locators. Different historical addresses can resolve to the same native campaign."
})
outcome_sources=[json.loads((root/"boom-native-index-transport.json").read_text())]
inputs={"previous":prior_ref,"primary_archive_indexes":outcome_sources[0],"frozen_source_archive_refs":attempt_refs,
        "index_program":directory+"/native_boomstarter.py","source_screen_program":directory+"/screen_boomstarter_native.py",
        "prior_tracker_alias_evidence":directory+"/previous-tracker-boom-routes.ndjson.gz",
        "local_queue_sha256":sha256((root/"boom-native-queue.ndjson").read_bytes()).hexdigest(),
        "capture_evidence_baseline":directory+"/native-archive-cursor.json"}
put("inputs.json",inputs)
cont=(f"Continue the queued first-party Boomstarter archive pass. {len(queue)-len(attempted)} original campaign addresses "
      "remain unattempted in the exact cursor. Use the same native identity and population set difference before counting. "
      "Retain undated or ambiguous scope rows as held, and verify any artifact or system-specific regional hex map through original publisher rules.")
put("method.json",{"method_audit":{"Boomstarter":"Independently attest native campaign ID, original scoped launch, and explicit creator-funded work. Reject identity conflicts and hold topical cases until source evidence settles them.",
                  "Population":"Named final below-goal deadline projects are disjoint from the cited historical successful count. No arithmetic uses the size of the CDX address index."},
 "updates":{"boomstarter":{"next":cont,"native_archive_cursor":directory+"/native-archive-cursor.json",
                          "native_archive_screen_ref":directory+"/screen-audit.json",
                          "terminal_non_success_new_refs":failure_refs},
            "v8":{"boomstarter_scope_evidence_ref":directory+"/material-verified-candidates.json"}}})
put("material-checks.json",{"manual_source_checks_ref":directory+"/material-verified-candidates.json",
                           "scope_quality_review_ref":directory+"/scope-qa.json",
                           "population_adjustment":delta,"population_source_ref":directory+"/population-update.json" if delta else source_control,
                           "new_confirmed_hexcrawl_signals":0,"ranking_gate":"waiting_for_verified_coverage_threshold"})
put("end-of-stage.json",{"status":"checkpoint_saved_target_pending","run_id":directory.split("/")[-1],
 "stage":"crowdfunding_70_boomstarter_native","started_at":started,"recorded_at":recorded,"previous_checkpoint":prior_ref,
 "last_successful_step":"Native archive campaign identities, original offers and final below-goal outcomes checked, deduplicated and preserved.",
 "failed_operation":{"tool":"HTTPS archival read","action":"Read exact original archived campaign pages","locator":"Boomstarter campaign URLs in native-archive-cursor.json"},
 "observed_error":dict(diag),"cause_status":"unknown" if diag else "not_applicable",
 "stop_reason":"Completed native archive tranche saved; the exact next tranche remains open.",
 "resume":cont,"needs_owner_action":False,"saved_results":[directory+"/summary.json",directory+"/report.md",
                                                        directory+"/native-archive-cursor.json"]})
def n(value):
    return f"{value:,}".replace(",","\u202f")
story=[
 f"В архиве оригинальных страниц Boomstarter проверены {n(len(attempts))} адресов. Установлено {n(screen['native_launch_proved'])} уникальных запусков по нативным ID. В счётчик разобранных вошло {n(len(accepted))} кампаний с подтверждённым предметом сбора. [Курсор и доказательства](native-archive-cursor.json).",
 f"В известный объём добавлены {n(delta)} кампаний, завершившихся ниже фиксированной цели. Прежняя нижняя граница Boomstarter включала только успешные кампании. Условия завершения и суммы сохранены по каждому нативному ID. [Сверка знаменателя](population-update.json)." if delta else "Знаменатель сохранён по предыдущим доказательствам.",
 "Оригинальное описание Uninvited Heroes подтверждает сборку локального подземелья. Для «Багрового песка» нативная страница подтверждает 81 спонсорство, применимость регионального гекскроула остаётся открытой. [Свидетельства по играм](material-verified-candidates.json).",
 f"В сохранённой очереди ещё {n(len(queue)-len(attempted))} архивных адресов. [Точное продолжение](native-archive-cursor.json).",
]
(root/"story-report.txt").write_text("\n\n".join(story)+"\n")
put("archive-publication-extra.json",{"gzip_refs":[*attempt_refs,*held_refs,*queue_refs,*failure_refs]})
