"""Write a checkpoint for the saved publisher queue."""
import json
from pathlib import Path
import sys

root=Path(sys.argv[1])
directory,previous_index,own_id,launched,retrieval_sha=sys.argv[2:7]
cursors=json.loads((root/"creator-fetch-audit.json").read_text())
replay=json.loads((root/"replay-audit.json").read_text())
new=sum(r["accepted"] for r in replay.values())
remaining=cursors["next_unattempted_from_saved_archive_urls"]
legacy="agent-work/research/crowdfunding/project-throughput/2026-12-27-214500-crowdfunding-70-stocked-archive-creator-links"
features={
    "source_index_and_archive_integrity":legacy+"/inputs.json",
    "legacy_credit_guard":legacy+"/legacy-credited-native.json.gz",
    "prior_cursors":[legacy+"/creator-fetch-cursor.ndjson.gz",previous_index+"/creator-fetch-cursor.ndjson.gz"],
    "this_tranche":[directory+"/"+s for s in ("priority-audit.json","priority-tranche.ndjson.gz","creator-fetch-audit.json","creator-fetch-cursor.ndjson.gz","creator-format-audit.json","accepted-publisher-metadata.ndjson.gz","replay-audit.json","material-checks.json","end-of-stage.json")],
    "bulk_comparison":[
        {"url":"https://huggingface.co/datasets/james-burton/kick_starter_funding_all_text","finding":"Viewer shows short pitches, slugs and creation/deadline fields, not independent full campaign story or a demonstrated native ID and launch date."},
        {"url":"https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0192012","finding":"Data availability points to neight-allen's dump already recorded as unavailable in the prior 65% source audit."},
        {"url":"https://fr.ulule.com/stats/","finding":"The platform describes its supplied datasets as anonymized and aggregated, not primary project text."}
    ]
}
next_action=(f"Continue with the remaining {remaining} eligible saved publisher links." if remaining else
    "Publisher URL queue is exhausted. Prefer larger stored complete Ulule campaign bodies with exact native identity and decisive funding language; keep existing holds when ambiguities persist. Compare independent Kickstarter archives for genuinely richer original campaign text and rewards before fetching another full dataset.")
method={
    "method_audit":{"Kickstarter":"Replay credited native IDs and verified routes before choosing unvisited unique public publisher URLs; exact title and offer format required, primary sources for RPG cases; unresolved scope and access failures separate.",
    "source_index_ref":features["source_index_and_archive_integrity"],"resume_ref":directory+"/creator-fetch-audit.json"},
    "updates":{"kickstarter":{"next":next_action,"new_creator_cursor_ref":directory+"/creator-fetch-cursor.ndjson.gz",
      "creator_index_ref":features["source_index_and_archive_integrity"],"historical_exact_credited_ids_ref":features["legacy_credit_guard"]},
      "v8":{"shadowdark_righteous_vow_3_ref":directory+"/material-checks.json"}}}
def dump(name,data):
 (root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
dump("inputs.json",features)
dump("method.json",method)
def n(i):return f"{i:,}".replace(",","\u202f")
notes=(f"Из {n(cursors['attempted_unique'])} оставшихся авторских ссылок {n(cursors['transport_counts'].get('http_200',0))} вернули читаемую страницу; "
       f"после проверки точного проекта и дедупликации сохранено **{n(new)}** решений. "
       f"Незапрошенных ссылок в подтверждённой очереди осталось {n(remaining)}. [Курсор](creator-fetch-audit.json).\n\n"
       "*Righteous Vow Vol. 3: The Mountain Dragon’s Brood* — подтверждённое готовое дополнение Shadowdark. Издатель описывает полный гекскроул в Двух Королевствах, подтверждает цифровую доставку и отделяет выпущенный том от базовой игры. 552 валовых спонсорства относятся к одной кампании выпуска. "
       "У *The Wilderness Books of Modular Maps* 4 126 спонсорств относятся к квадратным картам локальных сцен. У *Grio’s Guide to the Wildlands* 2 220 спонсорств за дополнение о путешествиях. Применимость к региональному наполнению гексов ещё требует проверки. [Первичные материалы](material-checks.json).\n")
(root/"story-report.txt").write_text(notes)
dump("end-of-stage.json",{"status":"checkpoint_saved_target_pending","run_id":own_id,
    "stage":"crowdfunding_70_finish_publisher_queue","launch_started_at":launched,"baseline_sha":retrieval_sha,
    "last_successful_step":"Audited the remaining publisher queue and replayed all credited identities.",
    "failed_operation":{"tool":"Python","action":"Read the previous publisher cursor","locator":previous_index+"/creator-fetch-cursor.ndjson.gz"},
    "observed_error":"KeyError: 'source_url'","cause_status":"confirmed",
    "recovery":"The packed cursor exposes publisher_link. The selector now reads that field and skips never-requested entries only from the attempted set.",
    "access_failures":cursors["transport_counts"],
    "stop_reason":"Completed archive publisher queue tranche. Overall 70-percent threshold remains open.",
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/material-checks.json"],"resume":next_action,"needs_owner_action":False})
