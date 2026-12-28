#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
dir="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-111130-crowdfunding-70-archive-variants-and-operations/summary.json"

python "$root/package_native_tranche.py" "$root" "batch70/repo/$previous" batch70/next82 > "$root/packaging-audit.json"
python "$root/apply_verified_scope.py" "$root"
python "$root/reconcile_pending.py" batch70/repo "$previous" "$root/kickstarter-bulk-decisions.ndjson" "$root/ulule-confirmed-production-decisions.ndjson" > "$root/replay-audit.json"

now="$(date -u +%FT%TZ)"
python "$root/prepare_checkpoint.py" "$root" "batch70/repo/$previous" "$base" "$id" "$started" "$now" 525775
python - "$root" <<'PY'
from pathlib import Path
import json
import sys
p=Path(sys.argv[1])
read=lambda name:json.loads((p/name).read_text())
c=read("public-warc-cursor.json")
a=read("bulk-screen-audit.json")
s=read("summary.json")
b=read("alternative-source-join.json")
def n(number):
    return f"{number:,}".replace(","," ")
(p/"story-report.txt").write_text(
 f"Проверена партия из {n(c['source_queue_positions_attempted']['fetched_archived_records'])} архивных адресов Kickstarter. "
 f"Из них {n(a['transport'].get('native_verified',0))} карточек прошли проверку нативного ID, канонического адреса и даты запуска на новом архивном диапазоне. "
 f"В зачёт вошли {n(s['new_decisions_by_platform'].get('Kickstarter',0))} решений Kickstarter и "
 f"{n(s['new_decisions_by_platform'].get('Ulule',0))} решений по расходам и целям кампаний Ulule. "
 "[Первичные решения и выборка](bulk-screen-audit.json) · [Ulule](original-ulule-production-audit.json).\n\n"
 "**Peril on the Purple Planet (DCC)**. Найден отдельный Kickstarter 2014 года с 807 валовыми спонсорствами. "
 "Архив автора подтверждает готовое приключение с разворотной региональной гекс-картой. "
 "В базовом сигнале v7 для Purple Planet указан сбор BackerKit 2024 года. Кампания 2014 года передана на сверку для v8. "
 "[Первичные свидетельства](regional-review.json).\n\n"
 "**Pirates & Dragons RPG**. Оглавление издания подтверждает отдельные разделы о путешествиях и морском переходе. "
 "Для оценки нужны сами правила перехода и сетка карты. В **3D Virtual Tabletop** сетка накладывается при импорте готового изображения. "
 "Редактирование региональных гексов остаётся неподтверждённым. У **Sprite Lamp** карты представляют собой текстуры освещения. "
 "[Свидетельства](regional-review.json).\n\n"
 f"В предыдущем индексе осталось {n(c['remaining_unopened_distinct_routes'])} ещё не запрошенных адресов. "
 f"Четыре дополнительных среза дали {n(c['comparison_route_count'])} адресов сверх прежней выборки. "
 f"После сверки с тремя выгрузками {n(c['comparison_after_stock_route_join'])} адресов остаются кандидатами на чтение, "
 f"для {n(c['comparison_with_exact_native_hint'])} найден предварительный нативный ID. "
 f"Сохранена первая отдельная очередь на {n(c['comparison_saved_queue_count'])} адресов. "
 "[Сверка](alternative-source-join.json) · [Курсор](public-warc-cursor.json).\n")
PY
python "$root/render_report.py" "$root" "batch70/repo/$launch_previous"
mkdir -p "batch70/repo/$dir"
cp "$root/summary.json" "$root/"*.ndjson.gz "batch70/repo/$dir/"
python "$root/verify_iteration.py" batch70/repo "$launch_previous" "$dir/summary.json" > "$root/verified-launch.json"
python - "$root" "$now" <<'PY'
import json
from pathlib import Path
import sys
p,stamp=Path(sys.argv[1]),sys.argv[2]
read=lambda name:json.loads((p/name).read_text())
cfg=read("stage-config.json")
verified=read("verified-launch.json")
d=cfg["directory"]
end={
 "status":"stage_completed_coverage_below_target","run_id":cfg["id"],"started_at":cfg["started"],"recorded_at":stamp,
 "stage":"Original Kickstarter campaigns from Common Crawl and retained Ulule source budgets",
 "last_successful_step":"Native identity, route and launch decisions replayed against all previously credited checkpoints.",
 "stop_reason":"Completed the 3200-address source tranche and saved the next locators.",
 "saved_results":[d+"/summary.json",d+"/report.md",d+"/public-warc-cursor.json"],
 "resume":read("material-checks.json")["next"],"needs_owner_action":False,"coverage_check":verified
}
transport=read("bulk-screen-audit.json")["transport"]
forbidden="HTTPError: HTTP Error 403: Forbidden"
if transport.get(forbidden):
    end.update(failed_operation="Read public Common Crawl WARC ranges listed by the CDXJ index",
               observed_error=forbidden,affected_archive_addresses=transport[forbidden],cause_status="unknown")
(p/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
cfg["label"]="crowdfunding original texts and comparative archive routes"
cfg["files"]=[
 "summary.json","report.md","method.json","replay-audit.json","material-checks.json","end-of-stage.json",
 "verified-launch.json","post-v7-evidence-index.json","bulk-screen-audit.json","packaging-audit.json",
 "public-index-comparison.json","public-warc-cursor.json","regional-review.json","original-ulule-production-audit.json",
 "alternative-source-join.json","finish_native_tranche.sh"
] + sorted(path.name for path in p.glob("*.py"))
if (p/"population-update.json").exists():
    cfg["files"].append("population-update.json")
assert all((p/x).stat().st_size for x in cfg["files"])
(p/"finish-config.json").write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
