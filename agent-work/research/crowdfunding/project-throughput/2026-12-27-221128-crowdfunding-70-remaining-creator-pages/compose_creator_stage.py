"""Summarize the audited publisher tranche and define the exact resume condition."""
from pathlib import Path
import json
import sys

root=Path(sys.argv[1])
directory,previous_index,own_id,launched,retrieval_sha=sys.argv[2:7]
cursors=json.loads((root/"creator-fetch-audit.json").read_text())
meta=json.loads((root/"creator-format-audit.json").read_text())
replay=json.loads((root/"replay-audit.json").read_text())
new=sum(r["accepted"] for r in replay.values())
remaining=cursors["next_unattempted_from_saved_archive_urls"]
src=[directory+"/"+s for s in (
    "priority-audit.json","priority-tranche.ndjson.gz","creator-fetch-audit.json","creator-fetch-cursor.ndjson.gz",
    "creator-format-audit.json","accepted-publisher-metadata.ndjson.gz","replay-audit.json",
    "material-checks.json","end-of-run.json")]
features={"source_index_and_archive_integrity":previous_index+"/inputs.json",
          "legacy_credit_guard":previous_index+"/legacy-credited-native.json.gz",
          "previous_cursor":previous_index+"/creator-fetch-cursor.ndjson.gz","this_tranche":src}
out=root/"inputs.json"
out.write_text(json.dumps(features,ensure_ascii=False,indent=2)+"\n")
method={"method_audit":{"Kickstarter":"Replay all credited native IDs and verified routes before selecting distinct public creator URLs, compare exact title and funded format with the original archive and owner scope, hold uncertain geometry and source errors. Count exact subsequent decisions only.",
                        "source_index_ref":features["source_index_and_archive_integrity"],
                        "resume_ref":directory+"/creator-fetch-audit.json"},
        "updates":{"kickstarter":{"next":f"Continue with the {remaining} eligible and not yet requested public creator URLs from the saved 8-snapshot index. Skip URLs in both tranche cursors. Use an independently verified larger original title plus detailed reward or story corpus when available.",
                  "new_creator_cursor_ref":directory+"/creator-fetch-cursor.ndjson.gz",
                  "creator_index_ref":features["source_index_and_archive_integrity"],
                  "historical_exact_credited_ids_ref":features["legacy_credit_guard"]},
                  "v8":{"archive_creator_followup_ref":directory+"/material-checks.json"}}}
(root/"method.json").write_text(json.dumps(method,ensure_ascii=False,indent=2)+"\n")
def n(i):return f"{i:,}".replace(",","\u202f")
notes=(f"Последняя партия дала **{n(new)}** решений. Из {n(cursors['attempted_unique'])} проверенных авторских ссылок "
       f"{n(cursors['transport_counts'].get('http_200',0))} вернули читаемую страницу. По проверенному индексу можно запросить "
       f"ещё {n(remaining)} отдельных URL. [Курсор](creator-fetch-audit.json).\n\n"
       "Восемь отдельных запусков 3DP4U финансировали STL-модели домов для локальных сцен. "
       "У *Unearthed Spoils Anthology Two* подтверждены 161 спонсорство за сборник и 5 включённых приключений. "
       "Для оценки региональной игры нужна проверка их карт. У *Hellfrost: Land of Fire* подтверждены 188 спонсорств за сеттинг, "
       "его региональная сетка и процедура пока не подтверждены. [Проверка источников](material-checks.json).\n\n"
       "В этом запуске также подтверждён *Stories from the Slough* — готовый системно-нейтральный гекскроул на 19 гексов "
       "с 306 валовыми спонсорствами. Две отдельные кампании MapForge дали 212 спонсорств за создание региональных гекс-карт. "
       "Это свидетельство спроса на инструмент.\n")
(root/"story-report.txt").write_text(notes)
diagnostics={
    "status":"checkpoint_saved_target_pending",
    "run_id":own_id,
    "stage":"crowdfunding_70_next_exact_publisher_tranche",
    "launch_started_at":launched,
    "baseline_sha":retrieval_sha,
    "last_successful_step":"Audited the already credited native IDs and saved exact decisions plus the public publisher cursor.",
    "failed_operation":{"tool":"curl","action":"Read the public directory of official legacy RPG files","locator":"https://downloads.tripleacegames.com/TAGRPGFREEBIESLEGACY.zip"},
    "observed_error":"HTTP/2 503",
    "error_code":503,
    "cause_status":"unknown",
    "stop_reason":"Completed the current scoped tranche after the budget window for claiming another stage. The overall 70-percent threshold remains open.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/material-checks.json"],
    "resume":method["updates"]["kickstarter"]["next"],
    "needs_owner_action":False,
    "automations":json.loads((root/"automation-status.json").read_text())
}
(root/"end-of-run.json").write_text(json.dumps(diagnostics,indent=2)+"\n")
