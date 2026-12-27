"""Summarize saved archive sources and conserved comparison data."""
import json
from pathlib import Path
import sys
from collections import Counter

root=Path(sys.argv[1])
directory=sys.argv[2]
audit=json.loads((root/"archive-link-index-audit.json").read_text())
fetch=json.loads((root/"creator-fetch-audit.json").read_text())
priority=json.loads((root/"priority-audit.json").read_text())
format_audit=json.loads((root/"creator-format-audit.json").read_text())
legacy=json.loads((root/"legacy-credit-audit.json").read_text())
inputs={name:directory+"/"+name for name in (
    "archive-link-index-audit.json","creator-fetch-audit.json","priority-audit.json","priority-tranche.ndjson.gz",
    "creator-fetch-cursor.ndjson.gz","accepted-publisher-metadata.ndjson.gz","legacy-credit-audit.json",
    "legacy-credit-matches.ndjson.gz","legacy-credited-native.json.gz","prior-fetch-error.json")}
inputs["archive_link_index_shards"]=[directory+"/"+p.name for p in sorted(root.glob("indexed-archive-creator-links-*.ndjson.gz"))]
inputs["historical_native_guard"]=[directory+"/legacy-credited-native.json.gz",directory+"/historical-exact-holds.json.gz"]
method={"method_audit":{
    "Kickstarter":"Match original identities by platform and native ID. Use the exact title, original funding pitch and public creator URLs, compare product metadata and formats with the regional scope, and keep insufficient or conflicting evidence unresolved.",
    "legacy_correction":"Trace older credited rows through the included manifest chain. Correct exact native-ID duplicates absent from the previous correction. Respect known cancelled evidence overlays and retain both locators.",
    "inputs_ref":directory+"/inputs.json",
}, "updates":{
    "kickstarter":{
        "next":"Apply the additional credited-ID guard before producing decisions. Compare dated 2015 and 2016 Web Robots archive stock against existing reviewed and local descriptions. Prefer the larger batch with exact new text. The 2023-08-17 full snapshot is small and can be tested concurrently within its stage. Continue unattempted product URL tranches when this yields more recoverable evidence.",
        "historical_exact_credited_ids_ref":directory+"/legacy-credited-native.json.gz",
        "legacy_dedup_ref":directory+"/legacy-credit-audit.json",
        "creator_url_cursor_ref":directory+"/creator-fetch-cursor.ndjson.gz",
        "creator_archive_links":inputs["archive_link_index_shards"],
    },
    "v8":{
        "archive_publisher_research_ref":directory+"/material-checks.json"
    }
}}
def n(value):
    return f"{value:,}".replace(",","\u202f")
def out(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
out(root/"inputs.json",inputs)
out(root/"method.json",method)
(root/"story-report.txt").write_text(
    f"В восьми сохранённых архивах нашлось {n(audit['eligible_unique_campaigns'])} кампаний с отдельными авторскими ссылками. "
    f"В приоритетной партии {n(priority['requested'])} ссылок, по {n(fetch.get('http_200',0))} доступны метаданные страниц. "
    f"Ещё {n(format_audit.get('legacy_exact_evidence_already_documented',0))} записей из партии уже есть в старых материалах. "
    "У Dark Forest подтверждены 1 621 валовое спонсорство и выход материалов. У приключения *Fallen Tower of Drakuur* описан гекскроул, привязка всех спонсорств к этому дополнению требует сверки наград. "
    "У *Ravaged by Storms* для Pirate Borg подтверждены выпуск и 632 спонсорства. Издатель описывает архипелаг и процедуры исследования, геометрию карты ещё предстоит проверить. "
    "[Курсор](creator-fetch-cursor.ndjson.gz) · [Первоисточники](material-checks.json).\n")
