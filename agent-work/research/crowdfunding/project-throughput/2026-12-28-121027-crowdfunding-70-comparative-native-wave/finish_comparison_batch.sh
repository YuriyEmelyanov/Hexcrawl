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

python "$root/package_comparison_batch.py" "$root" "batch70/repo/$previous" batch70/next83 > "$root/packaging-audit.json"
python "$root/make_manual_comparison.py" "$root"
python "$root/reconcile_pending.py" batch70/repo "$previous" "$root/kickstarter-bulk-decisions.ndjson" "$root/reviewed-local-scales.ndjson" > "$root/replay-audit.json"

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
def n(number):
    return f"{number:,}".replace(","," ")
f=c["source_queue_positions_attempted"]
lines=[
 f"Во второй самостоятельной выборке Common Crawl запрошены {n(f['fetched_archived_records'])} из {n(f['of_selected'])} адресов. "
 f"Нативный ID, адрес и дата запуска подтверждены у {n(a['transport'].get('native_verified',0))} карточек. "
 f"В зачёт вошли {n(s['new_decisions_by_platform'].get('Kickstarter',0))} решений. "
 "[Проверка](bulk-screen-audit.json) · [Курсор](public-warc-cursor.json).",
 f"Сохранено продолжение по {n(c['remaining_unopened_distinct_routes'])} адресам, "
 f"для {n(c['remaining_with_exact_joined_native_hint'])} из них в прежней выгрузке найден нативный ID.",
]
forbidden="HTTPError: HTTP Error 403: Forbidden"
if a["transport"].get(forbidden):
    lines.append(f"Публичный архив вернул HTTP 403 для {n(a['transport'][forbidden])} запросов. "
                 "Эти источники остаются открытыми.")
if (p/"regional-review.json").exists():
    review=read("regional-review.json")
    dispositions={r["disposition"] for r in review}
    if "confirmed_funded_hexcrawl_core_rules" in dispositions:
        lines.append("**Champions of ZED** — 259 валовых спонсорств. Подтверждены отдельное издание и заявленные правила создания мира и гекскроула. Автор описывает проверки при входе в новый гекс. Локатор правила в печатной версии остаётся открытым.")
    if "confirmed_region_hex_atlas_mixed_campaign" in dispositions:
        lines.append("**The Guide to Glorantha** — 1 276 валовых спонсорств смешанного сбора. Подтверждены пятимильные гекс-карты в выпущенном атласе и отдельные варианты наград с атласом. Число получателей и связь с базовыми правилами конкретной НРИ не установлены.")
    lines.append("[Сверка с первоисточниками](regional-review.json).")

(p/"story-report.txt").write_text("\n\n".join(lines)+"\n")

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
 "stage":"Joined Kickstarter original campaigns from four additional Common Crawl collections",
 "last_successful_step":"Native identity, route and launch decisions replayed against all previously credited checkpoints.",
 "stop_reason":"Completed a bounded interval and saved the next unopened locators.",
 "saved_results":[d+"/summary.json",d+"/report.md",d+"/public-warc-cursor.json"],
 "resume":read("material-checks.json")["next"],"needs_owner_action":False,"coverage_check":verified
}
transport=read("bulk-screen-audit.json")["transport"]
errors={name:count for name,count in transport.items() if name.startswith(("HTTPError:","URLError:","RuntimeError:","TimeoutError:"))}
if errors:
    end.update(failed_operation="Read public Common Crawl WARC ranges listed by the CDXJ index",
               observed_error=next(iter(errors)),transport_errors=errors,cause_status="unknown")
(p/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
cfg["label"]="crowdfunding original Kickstarter comparison batch"
cfg["files"]=[
 "summary.json","report.md","method.json","replay-audit.json","material-checks.json","end-of-stage.json",
 "verified-launch.json","post-v7-evidence-index.json","bulk-screen-audit.json","packaging-audit.json",
 "public-warc-cursor.json","selection-audit.json","finish_comparison_batch.sh"
] + sorted(path.name for path in p.glob("*.py")) + sorted(path.name for path in p.glob("*-transport.json"))
if (p/"regional-review.json").exists():
    cfg["files"].append("regional-review.json")
if (p/"population-update.json").exists():
    cfg["files"].append("population-update.json")
assert all((p/x).stat().st_size for x in cfg["files"])
(p/"finish-config.json").write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
