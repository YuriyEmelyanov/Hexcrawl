"""Compose reporting and precise continuation from the reviewed archive batch."""
from collections import Counter
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
directory,prev,started,status_time=sys.argv[2:6]
prior_publisher="agent-work/research/crowdfunding/project-throughput/2026-12-27-223247-crowdfunding-70-publisher-queue"
index_prior="agent-work/research/crowdfunding/project-throughput/2026-12-27-225137-crowdfunding-70-archive-join"
historic="agent-work/research/crowdfunding/2026-12-20-143022-boomstarter-catalog.json"
def read(name): return json.loads((folder/name).read_text())
def write(name,obj):
    (folder/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n")
cursor=read("archive-queue-cursor.json")
screen=read("source-screen-audit.json")
manual=read("manual-source-checks.json")
qa=read("scope-qa.json")
replayed=read("replay-audit.json")
source_diagnostics=read("source-diagnostics.json")
accepted={p.split("-startmen")[0]:data["accepted"] for p,data in replayed.items()}
counts={p:accepted.get(k,0) for k,p in [("planeta","Planeta.ru"),("boomstarter","Boomstarter")]}
attempted=cursor["unique_tracker_cards_attempted"]
remaining=cursor["not_yet_attempted"]
sources=source_diagnostics["attempted_index_refs"]
alternate=cursor["untouched_different_captures"]
if remaining:
    cont=(f"Continue from the {remaining} unattempted Startmen archive cards listed in exact cursor partitions. "
          f"There are also {alternate} later untouched archival captures for cards with insufficient original text. "
          "Keep prior decisions closed.")
else:
    cont=(f"The original card queue has been fully attempted. Compare {alternate} later untouched captures for "
          "records with absent text against the next available bulk source without repeating prior decisions.")

material={**manual,
          "confirmed_new_scope_verdicts":counts,
          "manual_candidate_review":qa,
          "archived_exact_route_counts":screen["original_platform_links"],
          "population_disposition":{
              "Planeta.ru":"All verified observations predate June 2019 and sit within the existing inception–June 2019 launch cohort. The current population lower bound already includes that cohort.",
              "Boomstarter":"The named archive cases cannot be reliably partitioned by final outcome from the aggregator. Its backed-to-date snapshots have proven stale. The recovered verified launch pool does not exceed the existing 2,752-project platform lower bound. No safely disjoint population increment was proved.",
          },
          "coverage_status":"below_70_percent",
          "ranking_result_status":"waiting_for_verified_coverage_threshold",
          "publish_exact_unresolved_sources":source_diagnostics["held_corpus"]}
write("material-checks.json",material)
write("inputs.json",{
    "archived_original_index":index_prior+"/startmen-cards-index.json.gz",
    "archived_origin_tracker_pilot":index_prior+"/startmen-pilot.ndjson.gz",
    "prior_category_archive_sources":historic,
    "new_exact_archival_observations":sources,
    "exact_in_scope_original_route_evidence":source_diagnostics["verified_observed_scope_refs"],
    "category_title_source_audit":directory+"/category-index-audit.json",
    "category_corroboration_refs":source_diagnostics["category_corroboration_refs"],
    "multicapture_evidence_ref":directory+"/startmen-multicapture-index.json.gz",
    "scope_assurance":"Require evidence of original launch in the period, a stable native campaign permalink, sufficiency of the creator's stated offer, and a negative result against the historical dedup ledger. In-scope launch windows do not establish an exact year.",
    "source_yield_comparison":"The dated Kickstarter CSV join supplied two adjudications. The Russian source pilot yielded 109 native links and 42 original pitches across 112 cards, a higher positive-text recovery rate. Old tracker totals were excluded as row evidence.",
})
write("method.json",{
    "method_audit":{"Planeta.ru and Boomstarter":"Read archived creator pitches and verify published campaign routes. Reinforce with separately archived original title statements/positive sponsorships. Require full batch native permalink and archive alias screening, replay of the exact 2,023 Planeta and 102 Boomstarter previously credited campaigns, and manual verification of successful classifications."},
    "updates":{
        "planeta":{"startmen_batch_ref":directory+"/archive-queue-cursor.json","next":cont},
        "boomstarter":{"startmen_batch_ref":directory+"/archive-queue-cursor.json","next":cont},
        "v8":{"regional_candidate_ref":prior_publisher+"/material-checks.json","tracker_scope_holds":directory+"/manual-source-checks.json"}
    },
})
write("end-of-stage.json",{
    "status":"checkpoint_saved_target_pending",
    "run_id":directory.split("/")[-1],
    "stage":"crowdfunding_70_startmen_native_route_cards",
    "started_at":started,"recorded_at":status_time,"previous_checkpoint":prev,
    "last_successful_step":"Original campaign identities and scopes were replayed against the recorded historical decisions. New conclusive decisions are in the compressed ledgers.",
    "failed_operation":{"tool":"HTTPS archival read","action":"Open the already captured public project card","locator":"https://web.archive.org/web/.../thestartman.ru/project/..."},
    "observed_error":cursor["transport_failures_by_returned_message"],
    "cause_status":"unknown" if cursor["transport_failures_by_returned_message"] else "not_applicable",
    "stop_reason":"Current research batch is saved. The 70-percent threshold remains open and original archive follow-up remains available.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/archive-queue-cursor.json"],
    "resume":cont,
    "needs_owner_action":False,
})
def n(value): return f"{value:,}".replace(",","\u202f")
frame=f"В архиве «Стартмена» пройдена вся очередь из {n(attempted)} адресов карточек." if not remaining else (
    f"В архиве «Стартмена» проверены {n(attempted)} из {n(cursor['full_allowlisted_source_cards'])} адресов карточек. "
    f"Осталось {n(remaining)} карточек без попытки чтения.")
scope_text=(f"{frame} Сохранены {n(counts['Planeta.ru'])} новых решений по Planeta.ru и "
            f"{n(counts['Boomstarter'])} по Boomstarter. Счётчик включает только кампании с установленной исходной "
            f"ссылкой, свидетельством состоявшегося запуска и конкретным назначением сбора. Для {n(alternate)} карточек "
            f"с недостаточным текстом есть ещё непрочитанные поздние снимки. [Курсор и ограничения архива](archive-queue-cursor.json).")

extra="«Бабрбук» подтверждён как путеводитель по Иркутску и Байкалу с заданиями для реальной поездки. Для *Hellfrost* в базе сохранена кампания русской локализации с 80 спонсорствами. Правила регионального гекскроула для этой редакции требуют отдельного свидетельства. [Источники по проектам](manual-source-checks.json)."
rating=f"*Righteous Vow Vol. 3: The Mountain Dragon’s Brood* пополнил доказательную базу готовых гекскроулов Shadowdark. В первоначальной кампании Kickstarter 552 спонсорства. [Подтверждение выпуска](../{prior_publisher.split('/')[-1]}/material-checks.json)."
(folder/"story-report.txt").write_text("\n\n".join([scope_text,extra,rating])+"\n")
