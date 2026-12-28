#!/usr/bin/env bash
set -euo pipefail

root="$(dirname -- "${BASH_SOURCE[0]}")"
config="$root/stage-config.json"
dir="$(jq -er .directory "$config")"
previous="$(jq -er .previous "$config")"
base="$(jq -er .base "$config")"
id="$(jq -er .id "$config")"
started="$(jq -er .started "$config")"
launch_previous="${HEXCRAWL_LAUNCH_BASELINE:-$previous}"
launch_count="$(jq -er .project_throughput.reviewed_unique "batch70/repo/$launch_previous")"

python "$root/adjudicate_regional_originals.py" "$root"
# Let a completed source-identity join enter the saved cursor before publishing.
join_cutoff="$(date -u -d "$started + 52 minutes" +%s)"
while [[ ! -s "$root/compare-untouched/stock-route-crosswalk.json" && -d "$root/confirmed-early-comparison" ]] &&
      (( $(date -u +%s) < join_cutoff )); do
    sleep 2
done
python "$root/package_comparison_batch.py" "$root" "batch70/repo/$previous" "${HEXCRAWL_PREVIOUS_LOCAL:-batch70/next94}" > "$root/packaging-audit.json"
ledgers=("$root/kickstarter-bulk-decisions.ndjson")
for optional in stocked-bounded-practical-decisions.ndjson stocked-publisher-scope-decisions.ndjson current-publisher-scope-decisions.ndjson retained-original-expense-decisions.ndjson retained-wayback-manufactured-decisions.ndjson gamefound-original-decisions.ndjson original-boomstarter-creator-decisions.ndjson ulule-confirmed-expense-decisions.ndjson original-ulule-production-decisions.ndjson public-original-scope-decisions.ndjson regional-source-decisions.ndjson backerkit-holiday-original-decisions.ndjson; do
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
python "$root/prepare_checkpoint.py" "$root" "batch70/repo/$previous" "$base" "$id" "$started" "$now" "$launch_count"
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
lines=[]
if (p/"backerkit-holiday-scope-audit.json").exists():
    bk=read("backerkit-holiday-scope-audit.json")
    lines.append(f"Из {n(bk['checked_native_campaigns'])} открытых карточек Holiday Market подтверждено "
                 f"{n(accepted('backerkit-holiday-original-decisions.ndjson'))} новых решений. "
                 f"Отдельно сохранено {n(bk['held'])} карточек, которым нужны сведения о составе наград или правилах. "
                 "[Кампания и награды](backerkit-holiday-scope-audit.json).")
    lines.append("**The Dungeon of Du’unix** — выпущенное приключение для D&D 5e с готовым региональным "
                 "гекскроулом на подходе к подземелью. Из 79 валовых спонсорств смешанного сбора "
                 "число получателей приключения неизвестно. [Издание и награда](gooey-duunix-evidence.json).")
if (p/"ulule-multilingual-holds-00000.ndjson.gz").exists():
    ulule=read("original-ulule-production-audit.json")
    lines.append(f"В четырёх сохранённых архивах Ulule сопоставлены авторские описания и поля расходов "
                 f"{n(ulule['candidate_exact_launches'])} ранее неразобранных франкоязычных запусков. "
                 f"Из них {n(accepted('original-ulule-production-decisions.ndjson'))} получили решение по конкретному "
                 f"предмету кампании и назначению средств. Отдельно сохранено {n(ulule['open_candidates'])} "
                 "карточек без достаточных подтверждений. [Источники и критерии](original-ulule-production-audit.json) · "
                 "[Оставшиеся карточки](ulule-multilingual-holds-00000.ndjson.gz).")
    lines.append("Для **Aux Marches du Pouvoir** автор подтвердил городскую карту столицы Наэссенс "
                 "и механику на домино. Кампания засчитана как разобранная, её издание не даёт оснований "
                 "для включения в региональный гекскроул. [Издание](https://melville.itch.io/aux-marches-du-pouvoir) · "
                 "[Кампания и авторские поля](ulule-judgments.json).")
if (p/"next-boomstarter-source-option.json").exists():
    boom=read("next-boomstarter-source-option.json")
    lines.append(f"Для следующей партии найдено {n(boom['native_ids_with_ge500_character_original_and_positive_funding_fields'])} "
                 "ранее неразобранных ID Boomstarter в трёх сохранённых архивах с авторским описанием от 500 "
                 "знаков и положительным опубликованным показателем финансирования. "
                 "[Объём, источники и порядок проверки](next-boomstarter-source-option.json).")

if c.get("next_unjoined_archive_routes"):
    lines.append(f"Для следующей партии сохранены {n(c['next_unjoined_archive_routes'])} адресов из новых индексов "
                 "2016–2018 годов. Перед запросами к исходным карточкам их нужно сверить с нативными ID в сохранённых выгрузках. "
                 "[Подборка и источники](next-unjoined-index-audit.json) · [Файлы очереди](public-warc-cursor.json).")
if c.get("fresh_next_source_audit",{}).get("catalog_join"):
    alias=c["fresh_next_source_audit"]["catalog_join"]
    duplicate_routes=alias["outcomes"].get("already_credited",0)
    if duplicate_routes:
        lines.append(f"Сверка {n(alias['source_candidates'])} адресов с нативными ID показала "
                     f"{n(duplicate_routes)} архивных ссылок на ранее разобранные проекты. "
                     "Сами ссылки не меняют охват. [Источники и совпадения](fresh-source-reconciliation.json).")
if (p/"public-original-pilot-audit.json").exists():
    pilot=read("public-original-pilot-audit.json")
    verified=sum(period["native_and_time_verified"] for period in pilot["by_launch_period"].values())
    with_story=sum(period["creator_story_ge_150"] for period in pilot["by_launch_period"].values())
    lines.append(f"Проверена выборка из {n(pilot['attempted_count'])} действующих адресов Kickstarter. "
                 f"Из {n(verified)} карточек с подтверждённым ID и датой лишь {n(with_story)} содержала "
                 "хотя бы 150 знаков авторского описания. "
                 f"Однозначные решения с учётом наград и дедупликации — {n(accepted('public-original-scope-decisions.ndjson'))}. "
                 "[Критерии и охват выборки](public-original-pilot-audit.json).")
if retained:
    links = []
    for label, name in (("Сохранённые оригиналы Wayback Machine", "retained-expense-audit.json"), ("Wayback Machine", "retained-wayback-offer-audit.json")):
        if (p/name).exists():
            links.append(f"[{label}]({name})")
    lines.append(f"Из сохранённых оригиналов после проверки наград получены дополнительные решения по Kickstarter — {n(retained)}. "
                 + " · ".join(links) + ".")
if stock:=accepted("stocked-bounded-practical-decisions.ndjson"):
    audit=read("stocked-bounded-practical-audit.json")
    lines.append(f"Сохранённые оригиналы Kickstarter дали {n(stock)} подтверждённых решений. "
                 f"Из {n(audit['distinct_native_rows'])} известных неразобранных ID "
                 f"у {n(audit['distinct_original_story_rows'])} были исходные развёрнутые описания. "
                 "Вердикты опираются на совпадение названного результата с конкретным назначением средств или оригинальными наградами. "
                 "[Корпус и проверки](stocked-bounded-practical-audit.json).")
    lines.append("Для Judges Guild Deluxe Collector’s Edition (874 валовых спонсорства) содержание комплекта установлено частично. "
                 "Упоминание гекскроулов в истории издателя не подтверждает наличие региональной гекс-процедуры в конкретном вознаграждении. "
                 "[Проверенные материалы](judges-guild-scope-review.json).")
    if any(str(row.get("native_id"))=="325317511" for row in map(json.loads,(p/"stocked-bounded-practical-decisions.ndjson").open())):
        lines.append("В Fantastic Adventures for 5e (1 171 валовое спонсорство) издатель подтверждает комплект из десяти приключений с картами отдельных мест. "
                     "Свидетельство сохранено в [разборе оригиналов](kickstarter-original-manual.json).")
if accepted("stocked-publisher-scope-decisions.ndjson"):
    dot=read("dotdungeon-publisher-evidence.json")
    lines.append(f"**.dungeon** подтверждена для сценария готовой игры. Цифровая редакция от 12 июня 2026 года "
                 f"содержит карту на 400 гексов. Автор связал её с сольными заданиями кампании 2025 года, "
                 f"у которой {n(dot['campaign']['gross_sponsorships'])} валовых спонсорств. "
                 "[Кампания, выпуск и сверка редакций](dotdungeon-publisher-evidence.json).")
if (p/"cloudbreaker-alpha-evidence.json").exists():
    cloud=read("cloudbreaker-alpha-evidence.json")
    lines.append(f"**Cloudbreaker Alliance** — {n(cloud['campaign']['gross_sponsorships'])} валовых спонсорств Kickstarter. "
                 "В открытом альфа-плейтесте игровой кампании есть гексы по 10 км, четырёхчасовой ход и две черновые карты. "
                 "Включение этой процедуры в выпущенные базовые правила и финальный выпуск гекскроула требуют подтверждения. "
                 "[Кампания и плейтест](cloudbreaker-alpha-evidence.json).")
if (p/"righteous-vow-5-evidence.json").exists():
    vow=read("righteous-vow-5-evidence.json")
    lines.append(f"**Righteous Vow 5** добавлен в число известных запусков. "
                 f"Kickstarter показывает {n(vow['campaign']['gross_sponsorships'])} валовых спонсорств. "
                 "Для решения по охвату ещё нужно подтвердить масштаб гекс-карты в издании. "
                 "[Оригинал и статус](righteous-vow-5-evidence.json).")
if (p/"fearsome-wilderness-publisher-evidence.json").exists():
    wilderness=read("fearsome-wilderness-publisher-evidence.json")
    lines.append(f"**Fearsome Wilderness: The Roleplaying Game** вышла с региональной картой и генерацией секторов. "
                 f"Новый сектор проходится за 4 часа, знакомый за 2. У отдельной кампании НРИ "
                 f"{n(wilderness['campaign']['gross_sponsorships'])} валовых спонсорств. "
                 "[Кампания, выпуск и правила](fearsome-wilderness-publisher-evidence.json).")
if (p/"inkwell-encounter-decks-evidence.json").exists():
    ink=read("inkwell-encounter-decks-evidence.json")
    lines.append(f"Издатель **Creature & Encounter RPG Card Decks** подтвердил выпуск и применение колод для наполнения гексов. "
                 f"Из {n(ink['campaign']['gross_sponsorships'])} валовых спонсорств смешанного сбора "
                 f"{n(ink['pledge_evidence']['distinct_tier_lower_bound'])} приходятся на две награды с прямо указанной колодой встреч. "
                 "Количество других получателей неизвестно. [Колоды, награды и издание](inkwell-encounter-decks-evidence.json).")
if (p/"location-cards-evidence.json").exists():
    loc=read("location-cards-evidence.json")
    lines.append(f"**Location Cards** предлагают вытянуть готовую локацию для гекса или составить её из признаков пяти карт. "
                 f"Из {n(loc['gross_sponsorships'])} валовых спонсорств у "
                 f"{n(loc['pledge_evidence']['distinct_tier_lower_bound'])} награда явно включала колоду Rural Locations. "
                 "Нативный ID уже учтён в охвате. "
                 "[Кампания, алиас и награды](location-cards-evidence.json).")
if (p/"runewild-publisher-evidence.json").exists():
    runewild=read("runewild-publisher-evidence.json")
    lines.append(f"Для **The Runewild**, выпущенного сеттинга D&D 5e с готовым региональным гекскроулом, "
                 f"первоисточник подтвердил {n(runewild['campaign']['gross_sponsorships'])} валовых спонсорств. "
                 "Успешная кампания уже учтена в охвате. Для v8 сохранена сверка с отдельным неудачным запуском. "
                 "[Кампания и выпуск](runewild-publisher-evidence.json).")
if not (p/"ulule-itemized-holds-00000.ndjson.gz").exists() and (other:=accepted("original-ulule-production-decisions.ndjson")):
    lines.append(f"В сохранённых авторских карточках Ulule получено {n(other)} дополнительных решений "
                 "по назначению проекта и смете. [Сверка карточек](original-ulule-production-audit.json).")
if (p/"gamefound-open-case-evidence.json").exists():
    lines.append("Для **Journeys Through Sands & Frost** издатель подтвердил две области, а фотографии показывают карты локаций и части обзорных карт. "
                 "На открытых фотографиях видны только части региональных карт, поэтому формат сетки остаётся открытым. "
                 "[Источники по проверенным случаям](gamefound-open-case-evidence.json).")
if (p/"legacy-original-probe.json").exists():
    probe=read("legacy-original-probe.json")
    lines.append(f"В проверочной выборке старого индекса 2015 года оригинальный текст найден у "
                 f"{n(probe['creator_story_ge_150_chars'])} из {n(probe['sample_count'])} карточек. "
                 "Архивную запись засчитывали только после проверки ответа, нативного ID и назначения кампании. "
                 "[Проверка старого формата](legacy-original-probe.json).")
if (p/"planeta-archive-audit.json").exists():
    other=read("planeta-archive-audit.json")
    lines.append(f"В архивных индексах Planeta.ru — {n(other['candidate_route_count'])} адреса. "
                 f"По выборке из {n(other['sample_size'])} адресов новых решений нет. "
                 "[Курсор и проверка Planeta.ru](planeta-archive-audit.json).")
if (p/"original-boomstarter-creator-audit.json").exists():
    boom=read("original-boomstarter-creator-audit.json")
    lines.append(f"В трёх сохранённых архивах Boomstarter проверено {n(boom['eligible_native_ids'])} "
                 f"уникальных карточек, включая {n(boom['long_funded_priority'])} с подробными описаниями "
                 "и положительным показателем финансирования. "
                 f"Получено {n(accepted('original-boomstarter-creator-decisions.ndjson'))} новых решений. "
                 f"Остальные {n(boom['open_candidates'])} карточек сохранены отдельными партиями. "
                 "[Критерии, архивы и сверка](original-boomstarter-creator-audit.json).")
    lines.append("Для Hellfrost, «Преддверия» и набора Fighting Fantasy подтверждены предметы кампаний. "
                 "Применимость региональных гексов к предложенным изданиям остаётся открытой. "
                 "[Точные издания и источники](boomstarter-tabletop-boundaries.json).")
if (p/"ulule-public-replay-audit.json").exists():
    ulule=read("ulule-public-replay-audit.json")
    lines.append(f"Для Ulule найдены {n(ulule['candidate_rows'])} архивных страниц по уже известным ID. "
                 f"Из полного текста кампаний и наград получено {n(s['new_decisions_by_platform'].get('Ulule',0))} новых решений. "
                 "[Курсор и проверка Ulule](ulule-public-replay-audit.json).")
if (p/"earlier-archive-reconciliation.json").exists():
    early=read("earlier-archive-reconciliation.json")
    original=early["routing"]["new_routes_before_native_reconciliation"]
    credited=early["stock_comparison"]["outcomes"].get("already_credited",0)
    recovered=early["promoted"]["promoted_rich_source_routes"]
    lines.append(f"В ранних индексах из {n(original)} адресов предварительной выборки {n(credited)} совпали с уже разобранными кампаниями. "
                 f"В рабочую очередь перенесены {n(recovered)} ранних копий. [Сверка ранних индексов](earlier-archive-reconciliation.json).")

if c.get("fresh_next_source_audit"):
    x=c["fresh_next_source_audit"]
    promotion=read("selection-audit.json").get("promotion",{})
    redirects=promotion.get("promoted_rich_source_routes",0)
    if redirects and not (p/"earlier-archive-reconciliation.json").exists():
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

recovered_indexes=sorted((p/"fresh-cdx").glob("*-curl-audit.json"))
recovered_indexes=[index for index in recovered_indexes if read("fresh-cdx/"+index.name).get("unique_routes")]
if recovered_indexes:
    sources=" · ".join(f"[{read('fresh-cdx/'+index.name)['collection']}](additional-index-{index.name})" for index in recovered_indexes)
    lines.append(f"После тайм-аутов прочитаны точные диапазоны {n(len(recovered_indexes))} поздних индексов. {sources}.")
    selection=read("selection-audit.json")
    pilot=selection.get("later_archive_sample",{})
    if pilot.get("by_collection") and pilot["end_position"]>pilot["start_position"]:
        name=f"original-warcs-{pilot['start_position']:05d}-{pilot['end_position']:05d}.ndjson"
        with (p/name).open() as source:
            sample=[row for row in map(json.loads,source) if not row.get("error")]
        full=sum(len(row["story"])>=150 for row in sample)
        lines.append(f"В пробном проходе по поздним копиям подтверждены ID, адрес и дата {n(len(sample))} карточек из {n(pilot['end_position']-pilot['start_position'])}. "
                     f"Авторский текст от 150 знаков восстановлен у {n(full)}. [Диапазон пробы](selection-audit.json) · [Проверка по коллекциям](bulk-screen-audit.json).")
    joined=selection.get("later_known_native_batch",{})
    if joined and joined["end_position"]>joined["start_position"]:
        lines.append(f"Из поздних индексов дополнительно выбраны {n(joined['end_position']-joined['start_position'])} карточек с уже установленными нативными ID. "
                     "Прирост включает только решения по содержанию карточек. [Диапазон](selection-audit.json).")

collection_stats=a.get("by_collection",{})
november=collection_stats.get("CC-MAIN-2019-47",{})
december=collection_stats.get("CC-MAIN-2019-51",{})
if november.get("verified_native_launches") and december.get("verified_native_launches"):
    lines.append(f"В ноябрьской коллекции 2019 года текст от 150 знаков сохранился у {n(november.get('creator_story_ge_150_chars',0))} "
                 f"из {n(november['verified_native_launches'])} проверенных карточек. "
                 f"В декабрьской — у {n(december.get('creator_story_ge_150_chars',0))} из {n(december['verified_native_launches'])}. "
                 "[Проверка по коллекциям и типам страниц](bulk-screen-audit.json).")
if (p/"earlier-creator-recovery-audit.json").exists() or (p/"sparse-capture-hydration-audit.json").exists():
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
                     "[Сравнение коллекций](bulk-screen-audit.json).")

forbidden="HTTPError: HTTP Error 403: Forbidden"
if a["transport"].get(forbidden):
    lines.append(f"Публичный архив вернул HTTP 403 для {n(a['transport'][forbidden])} запросов. "
                 f"Отдельно сохранено {n(c['retryable_source_routes'])} адресов с временными ошибками получения. "
                 "[Точные диапазоны](public-warc-cursor.json).")
if c["retryable_source_routes"] and not a["transport"].get(forbidden):
    lines.append(f"Для {n(c['retryable_source_routes'])} адресов с временными сетевыми ошибками сохранена "
                 "отдельная очередь повторных запросов. [Точные диапазоны](public-warc-cursor.json).")
if (p/"hex-dek-followup-evidence.json").exists():
    lines.append("Издатель подтвердил выпуск **Hex Dek**, 817 валовых спонсорств в отдельной кампании. "
                 "Ведущий выбирает фрагмент карты из семи гексов с описанной локацией и таблицей встреч. Колода подходит для наполнения карты в разных НРИ. "
                 "В сборе **Notices & Quests** она шла отдельным дополнением. Число получателей колоды в этом сборе неизвестно. "
                 "[Кампании и подтверждение выпуска](hex-dek-followup-evidence.json).")

if (p/"regional-review.json").exists() and read("regional-review.json"):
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
    if 1759059827 in regional_ids:
        lines.append("Издатель **WishTaker** подтвердил выпуск приключения с картой путешествия. Геометрия этой карты и правила работы с региональными гексами пока не установлены.")
    if 791208866 in regional_ids:
        lines.append("Архив **Discbound On Demand** подтвердил предложение сменных страниц атласа с гекс-сеткой и страниц региональных карт. Для регионального шаблона нужна проверка самой страницы. Кампания отменена.")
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
 "stage":"Resolve bounded original author deliverables and exact funding uses on Kickstarter, Boomstarter and Ulule",
 "last_successful_step":"Native identity, route and launch decisions replayed against all previously credited checkpoints.",
 "stop_reason":"Completed a bounded interval and saved the next unopened locators.",
 "saved_results":[d+"/summary.json",d+"/report.md",d+"/public-warc-cursor.json"],
 "resume":read("summary.json")["next"],"needs_owner_action":False,"coverage_check":verified
}
transport=read("bulk-screen-audit.json")["transport"]
errors={name:count for name,count in transport.items() if name.startswith(("HTTPError:","URLError:","RuntimeError:","TimeoutError:"))}
if errors:
    end.update(failed_operation="Read public Common Crawl WARC ranges listed by the CDXJ index",
               observed_error=next(iter(errors)),transport_errors=errors,cause_status="unknown")
(p/"end-of-stage.json").write_text(json.dumps(end,ensure_ascii=False,indent=2)+"\n")
cfg["label"]="crowdfunding verified Kickstarter funding purposes and original rewards"
cfg["files"]=[
 "summary.json","report.md","method.json","replay-audit.json","material-checks.json","end-of-stage.json",
 "verified-launch.json","post-v7-evidence-index.json","bulk-screen-audit.json","packaging-audit.json",
 "public-warc-cursor.json","selection-audit.json","finish_next_wave.sh","resume_original_ranges.sh","regional-judgments.json",
 "kickstarter-reward-veto.json", "kickstarter-original-manual.json", "judges-guild-scope-review.json"
] + sorted(path.name for path in p.glob("*.py")) + sorted(path.name for path in p.glob("*-transport.json"))
for optional in ("gamefound-case-judgments.json","gamefound-open-case-evidence.json","planeta-archive-audit.json","gamefound-original-audit.json","regional-review.json","fresh-source-reconciliation.json","retained-expense-audit.json","retained-wayback-offer-audit.json","stocked-bounded-practical-audit.json","dotdungeon-publisher-evidence.json","fearsome-wilderness-publisher-evidence.json","runewild-publisher-evidence.json","inkwell-encounter-decks-evidence.json","location-cards-evidence.json","cloudbreaker-alpha-evidence.json","righteous-vow-5-evidence.json","stocked-publisher-scope-audit.json","legacy-original-probe.json","legacy-alternate-audit.json","earlier-creator-recovery-audit.json","stocked-sparse-recovery-audit.json","public-original-pilot-audit.json","next-unjoined-index-audit.json","source-comparison-history.json","original-boomstarter-creator-audit.json","original-ulule-production-audit.json","ulule-public-replay-audit.json","ulule-public-index-audit.json"):
    if (p/optional).exists(): cfg["files"].append(optional)
for optional in ("bitter-reach-evidence.json", "bitter-reach-pledges-verify.json", "regional-followup-pledges.json", "independent-source-review.json","source-body-availability-audit.json","sparse-capture-hydration-audit.json","hex-dek-followup-evidence.json","earlier-archive-reconciliation.json", "backerkit-holiday-evidence.json", "backerkit-holiday-scope-audit.json", "backerkit-holiday-judgments.json"):
    if (p/optional).exists():
        cfg["files"].append(optional)
if ("append_later_archive_sample.py" in cfg["files"]
        and not read("selection-audit.json").get("later_archive_sample")):
    cfg["files"].remove("append_later_archive_sample.py")
if (p/"fresh-cdx").is_dir():
    for path in sorted((p/"fresh-cdx").glob("*-audit.json")):
        name="additional-index-"+path.name
        (p/name).write_bytes(path.read_bytes())
        cfg["files"].append(name)
for label in ("legacy-cdx", "2021-cdx", "2020-continuation-cdx"):
    source=p/label
    if not source.is_dir():
        continue
    for path in sorted(source.glob("*-audit.json")):
        name=label+"-"+path.name
        (p/name).write_bytes(path.read_bytes())
        cfg["files"].append(name)
if (p/"population-update.json").exists():
    cfg["files"].append("population-update.json")
assert all((p/x).stat().st_size for x in cfg["files"])
(p/"finish-config.json").write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+"\n")
PY
cat "$root/verified-launch.json"
