#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
dir="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="agent-work/research/crowdfunding/project-throughput/2026-12-28-155008-crowdfunding-70-richer-archive-sources/summary.json"

python "$root/adjudicate_regional_originals.py" "$root"
python "$root/package_comparison_batch.py" "$root" "batch70/repo/$previous" batch70/next90 > "$root/packaging-audit.json"
ledgers=("$root/kickstarter-bulk-decisions.ndjson")
for optional in retained-original-expense-decisions.ndjson retained-wayback-manufactured-decisions.ndjson gamefound-original-decisions.ndjson original-boomstarter-creator-decisions.ndjson ulule-confirmed-expense-decisions.ndjson regional-source-decisions.ndjson; do
    if [[ -s "$root/$optional" ]]; then ledgers+=("$root/$optional"); fi
done
python "$root/reconcile_pending.py" batch70/repo "$previous" "${ledgers[@]}" > "$root/replay-audit.json"

python - "$root" "${ledgers[@]}" <<'PYCODE'
from collections import Counter
import json
from pathlib import Path
import sys
root=Path(sys.argv[1])
audit_path=root/"bulk-screen-audit.json"
audit=json.loads(audit_path.read_text())
decisions=Counter()
for file in map(Path,sys.argv[2:]):
    for row in map(json.loads,file.open()):
        if row.get("collection"):
            decisions[row["collection"]]+=1
for source, counts in audit["by_collection"].items():
    counts["new_reconciled_decisions"]=decisions[source]
audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")
PYCODE

now="$(date -u +%FT%TZ)"
python "$root/prepare_checkpoint.py" "$root" "batch70/repo/$previous" "$base" "$id" "$started" "$now" 528102
python - "$root" <<'PY'
from pathlib import Path
import json
import sys
p=Path(sys.argv[1])
read=lambda name:json.loads((p/name).read_text())
c=read("public-warc-cursor.json")
a=read("bulk-screen-audit.json")
s=read("summary.json")
replayed=read("replay-audit.json")
def accepted(name):
    return replayed.get(name,{}).get("accepted",0)
def n(number):
    return f"{number:,}".replace(","," ")
f=c["source_queue_positions_attempted"]
fresh=accepted("kickstarter-bulk-decisions.ndjson")+accepted("regional-source-decisions.ndjson")
retained=accepted("retained-original-expense-decisions.ndjson")+accepted("retained-wayback-manufactured-decisions.ndjson")
lines=[
 f"В сохранённой выборке Common Crawl запрошены {n(f['fetched_archived_records'])} из {n(f['of_selected'])} адресов. "
 f"Нативный ID, адрес и дата запуска подтверждены у {n(a['transport'].get('native_verified',0))} карточек. "
 f"Число решений по новым архивным страницам после сверки с прежним реестром — {n(fresh)}. "
 "[Проверка](bulk-screen-audit.json) · [Курсор](public-warc-cursor.json).",
 f"Сохранено продолжение по {n(c['remaining_unopened_distinct_routes'])} адресам, "
 f"для {n(c['remaining_with_exact_joined_native_hint'])} из них в прежней выгрузке найден нативный ID.",
]
if retained:
    lines.append(f"Из сохранённых оригиналов после проверки наград получены дополнительные решения по Kickstarter — {n(retained)}. "
                 "[Common Crawl](retained-expense-audit.json) · [Wayback Machine](retained-wayback-offer-audit.json).")
if (p/"gamefound-original-audit.json").exists():
    games=read("gamefound-original-audit.json")
    lines.append(f"На Gamefound по материалам издателей добавлены решения по {n(s['new_decisions_by_platform'].get('Gamefound',0))} кампаниям. "
                 "В Ronin's Revenge путь между боями задаёт журнал с голосованием, поле боя состоит из 12×12 квадратов. "
                 "Escape the Dark Castle / Forest проходит по колодам глав. "
                 "[Кампании и правила](gamefound-case-judgments.json) · [Открытые случаи](gamefound-open-case-evidence.json).")
if (p/"planeta-archive-audit.json").exists():
    other=read("planeta-archive-audit.json")
    lines.append(f"В архивных индексах Planeta.ru — {n(other['candidate_route_count'])} адреса. "
                 f"По выборке из {n(other['sample_size'])} адресов новых решений нет. "
                 "[Курсор и проверка Planeta.ru](planeta-archive-audit.json).")
if (p/"original-boomstarter-creator-audit.json").exists():
    boom=read("original-boomstarter-creator-audit.json")
    lines.append(f"В сохранённых карточках Boomstarter проверены новые признаки по {n(boom['eligible_native_ids'])} ранее отложенным ID. "
                 f"Прирост по площадке — {n(s['new_decisions_by_platform'].get('Boomstarter',0))}. "
                 "[Проверка по авторским описаниям](original-boomstarter-creator-audit.json).")
if (p/"ulule-public-replay-audit.json").exists():
    ulule=read("ulule-public-replay-audit.json")
    lines.append(f"Для Ulule найдены {n(ulule['candidate_rows'])} архивных страниц по уже известным ID. "
                 f"Из полного текста кампаний и наград получено {n(s['new_decisions_by_platform'].get('Ulule',0))} новых решений. "
                 "[Курсор и проверка Ulule](ulule-public-replay-audit.json).")
if c.get("fresh_next_source_audit"):
    x=c["fresh_next_source_audit"]
    promotion=read("selection-audit.json").get("promotion",{})
    redirects=promotion.get("promoted_rich_source_routes",0)
    if redirects:
        lines.append(f"По новым архивным индексам Common Crawl подняты в очереди {n(redirects)} адресов. "
                     "Сами индексы служат источником адресов для проверки. "
                     "[Сверка с выгрузками](fresh-source-reconciliation.json).")
    if x["fresh_exact_native_hints"]:
        lines.append(f"У {n(x['fresh_exact_native_hints'])} дополнительных непросмотренных архивных адресов найден нативный ID. "
                     "[Сверка с выгрузками](fresh-source-reconciliation.json).")
    timeouts=sum(1 for path in (p/"fresh-cdx").glob("*-audit.json")
                 if "timed out" in json.loads(path.read_text()).get("observed_error",""))
    if timeouts:
        lines.append(f"Тайм-аут получен при чтении {n(timeouts)} дополнительных архивных индексов. Для запросов к оригинальным карточкам сохранены отдельные повторные попытки. [Курсор](public-warc-cursor.json).")

if (p/"sparse-capture-hydration-audit.json").exists():
    coverage=a.get("by_collection",{})
    old=[counts for key,counts in coverage.items() if key.startswith(("CC-MAIN-2017-","CC-MAIN-2018-","CC-MAIN-2019-"))]
    thin=[counts for key,counts in coverage.items() if key.startswith("CC-MAIN-2020-")]
    def available(rows):
        return (sum(v.get("creator_story_ge_150_chars",0) for v in rows),
                sum(v.get("verified_native_launches",0) for v in rows))
    rich_old, old_total=available(old)
    rich_2020, total_2020=available(thin)
    if old_total and total_2020:
        lines.append(f"В копиях 2017–2019 годов основной текст сохранился у {n(rich_old)} из {n(old_total)} проверенных карточек. "
                     f"В копиях 2020 года — у {n(rich_2020)} из {n(total_2020)}. "
                     "[Сравнение коллекций](bulk-screen-audit.json) · [Проверка содержимого страницы](sparse-capture-hydration-audit.json).")

forbidden="HTTPError: HTTP Error 403: Forbidden"
if a["transport"].get(forbidden):
    lines.append(f"Публичный архив вернул HTTP 403 для {n(a['transport'][forbidden])} запросов. "
                 f"Отдельно сохранено {n(c['retryable_source_routes'])} адресов с временными ошибками получения. "
                 "[Точные диапазоны](public-warc-cursor.json).")
if (p/"regional-review.json").exists():
    review=read("regional-review.json")
    dispositions={r["disposition"] for r in review}
    regional_ids={int(r["native_id"]) for r in review}
    if 1731596870 in regional_ids:
        lines.append("**Forbidden Lands: The Bitter Reach** — выпущенное дополнение с готовой региональной гекс-картой и размещаемыми ведущим локациями. Из 3 585 валовых спонсорств смешанного сбора у 3 402 награда прямо включала книгу дополнения, в том числе у 3 200 — печатную книгу с физическими разблокированными наградами. 24 спонсорства без установленной награды не отнесены к дополнению. [Разбивка и первоисточники](bitter-reach-evidence.json).")
    if 273320183 in regional_ids or 1079310553 in regional_ids:
        lines.append("У **The Folio #22** гекс-карты относятся к этажу подземелья. У **Jinda-Hikari** гексы описывают подставки миниатюр, карты показывают палубы кораблей.")
    if 1038565017 in regional_ids:
        lines.append("Из двух ранее учтённых сборов получены дополнительные свидетельства. **Battle Star: Trek Wars** для Alpha Blue подтверждает наполнение космической гекс-карты через бросок по карте и таблицу событий сектора. У кампании 222 валовых спонсорства. Печатная гекс-карта явно указана в награде для 3 спонсорств. У **The S’rulyan Vault II** дополнительная региональная таблица требовала $2 000, а сбор составил $1 790, поэтому его 147 валовых спонсорств относятся к подземелью. [Награды и порог](regional-followup-pledges.json).")
    if 108545045 in regional_ids:
        lines.append("Для **Retro 1E & 5E Fantasy Mini-Adventure Set 2** подтверждена привязка синих гекс-карт к этажам подземелья Kasbah. Кампания исключена по масштабу карты.")
    if 386059098 in regional_ids:
        lines.append("**Pixel Loot — Overland Travel**, 86 валовых спонсорств. По полному описанию авторов колода задаёт дорожные события через интервалы времени и генерирует встречных персонажей. В правилах карт нет процедуры размещения событий по гексам. Это снимает неопределённость прежней карточки.")
    if "held_for_core_edition_regional_grid_and_procedure" in dispositions:
        lines.append("**Astonishing Swordsmen & Sorcerers of Hyperborea 2E**, 897 валовых спонсорств. В награде подтверждены карта сеттинга и газеттер. Свободно доступная таблица Бена Болла выбирает встречу по региону и местности текущего гекса. Это отдельное опубликованное дополнение. Его включение в тираж 2E не подтверждено.")
    if "held_for_regional_hex_grid_in_funded_edition" in dispositions:
        lines.append("У **The Complete White Ship Campaign** подтверждён выпуск и задокументировано 251 валовое спонсорство. Для входящих в издание островных приключений пока не установлены региональная гекс-сетка или процедура наполнения гексов.")
    if "confirmed_regional_hexcrawl_in_funded_offer_release_unknown" in dispositions:
        lines.append("**The Driftwood Verses** — 452 валовых спонсорства. Кампания обещала морскую карту Вальфисмера с описаниями более 60 гексов для Lamentations of the Flame Princess и совместимых НРИ. Выпуск полного издания пока не подтверждён.")
    if "confirmed_regional_map_and_separate_encounter_offer" in dispositions:
        lines.append("**The Wilderness of the Lost Realms** — 294 валовых спонсорства. В кампании подтверждены готовые континентальные карты в гекс-формате и островные карты с отдельной таблицей встреч. Количество выбравших гекс-версию и правила привязки встреч к гексам пока не установлены.")
    if "held_for_grid_and_released_worldgen_procedure" in dispositions:
        lines.append("**Hypercorps 2099 Wasteland** — 97 валовых спонсорств. Издатель подтвердил выпуск генератора регионов для D&D 5E. Геометрия карты и процедура размещения гексов остаются открытыми.")
    if "confirmed_funded_hexcrawl_core_rules" in dispositions:
        lines.append("**Champions of ZED** — 259 валовых спонсорств. Подтверждены отдельное издание и заявленные правила создания мира и гекскроула. Автор описывает проверки при входе в новый гекс. Локатор правила в печатной версии остаётся открытым.")
    if "confirmed_region_hex_atlas_mixed_campaign" in dispositions:
        lines.append("**The Guide to Glorantha** — 1 276 валовых спонсорств смешанного сбора. Подтверждены пятимильные гекс-карты в выпущенном атласе и отдельные варианты наград с атласом. Число получателей и связь с базовыми правилами конкретной НРИ не установлены.")
    if "confirmed_regional_hex_map_in_optional_reward" in dispositions:
        lines.append("**Calidar: Dreams of Aerie** — 259 валовых спонсорств. Основная награда представляет собой приключение на летающем цирке с планами палуб. Региональная гекс-карта Мериата фигурирует в дополнительном предложении. Выбор этого дополнения спонсорами отдельно не раскрыт.")
    if 513836041 in regional_ids:
        lines.append("У **Josiender Rulebook and the First Saga** подтверждён боевой плакат с гексами. Региональная процедура в правилах и картах приключения остаётся открытой. Сбор не достиг цели.")
    if 570027783 in regional_ids:
        lines.append("Для **Meanders**, **Valkyrie** и **Gamer Gridz** подтверждены поля отдельных столкновений или тактического боя. Сведения о региональной карте из этих кампаний в рейтинг не входят.")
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
 "stage":"Review and reconcile archived original crowdfunding offers",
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
 "public-warc-cursor.json","selection-audit.json","finish_next_wave.sh","resume_original_ranges.sh","regional-judgments.json",
 "retained-wayback-manual-holds.json"
] + sorted(path.name for path in p.glob("*.py")) + sorted(path.name for path in p.glob("*-transport.json"))
for optional in ("gamefound-case-judgments.json","gamefound-open-case-evidence.json","planeta-archive-audit.json","gamefound-original-audit.json","regional-review.json","fresh-source-reconciliation.json","retained-expense-audit.json","retained-wayback-offer-audit.json","original-boomstarter-creator-audit.json","original-ulule-production-audit.json","ulule-public-replay-audit.json","ulule-public-index-audit.json"):
    if (p/optional).exists(): cfg["files"].append(optional)
for optional in ("bitter-reach-evidence.json", "bitter-reach-pledges-verify.json", "regional-followup-pledges.json", "independent-source-review.json","source-body-availability-audit.json","sparse-capture-hydration-audit.json"):
    if (p/optional).exists():
        cfg["files"].append(optional)
if (p/"fresh-cdx").is_dir():
    for path in sorted((p/"fresh-cdx").glob("*-audit.json")):
        name="additional-index-"+path.name
        (p/name).write_bytes(path.read_bytes())
        cfg["files"].append(name)
if (p/"population-update.json").exists():
    cfg["files"].append("population-update.json")
assert all((p/x).stat().st_size for x in cfg["files"])
(p/"finish-config.json").write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
