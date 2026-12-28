"""Write the archived source cursor and attributable known-population additions."""
import gzip
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import sys
from kickstarter_wayback import project_url

folder=Path(sys.argv[1])
directory,previous,started,recorded=sys.argv[2:6]
previous_cut=Path("batch70/repo")/previous
old=json.loads(previous_cut.read_text())
preceding_archive_cursor=old["next"]["kickstarter"]["new_wayback_archive_cursor"]
audit=json.loads((folder/"archive-scope-audit.json").read_text())
pilot=json.loads((folder/"archive-queue-audit.json").read_text())

def put(file,record):
    (folder/file).write_text(json.dumps(record,ensure_ascii=False,indent=2)+"\n")

files={}
untouched_by_type={"fresh_routes":0,"original_description_recovery":0}
untouched=folder/"untouched-captures.ndjson"
if untouched.exists():
    for row in map(json.loads,untouched.open()):
        cohort="original_description_recovery" if row.get("expected_capture_sha256") else "fresh_routes"
        untouched_by_type[cohort]+=1
decision_ledgers=tuple(
    file for file in ("kickstarter-wayback-decisions.ndjson","kickstarter-primary-confirmed-decisions.ndjson",
                     "kickstarter-scoped-production-decisions.ndjson","kickstarter-stocked-products-decisions.ndjson")
    if (folder/file).exists())
current_native_ids={r["native_id"] for filename in decision_ledgers for r in map(json.loads,(folder/filename).open())}
for name,step in (("archive-queue",1800),("source-attempts",1000),("untouched-captures",1600),
                  ("population-novel",500),("next-capture-queue",1250),("next-route-stock",1200),
                  ("unjoined-cdx-index",2200),("pending-native-join",2200),("parser-recovery-attempts",900),
                  ("legacy-description-backlog",1700)):
    source=folder/(name+".ndjson")
    rows=list(map(json.loads,source.open())) if source.exists() else []
    if name=="next-capture-queue":
        before=len(rows)
        rows=[r for r in rows if r.get("frame_native_id") not in current_native_ids]
        already_finished=before-len(rows)
        by_native={}
        alternatives=[]
        for row in sorted(rows,key=lambda r:(r["capture"],r["original_url"]),reverse=True):
            native=row["frame_native_id"]
            if native in by_native:
                alternatives.append(row)
            else:
                by_native[native]=row
        rows=sorted(by_native.values(),key=lambda r:(r["capture"],r["original_url"]))
        next_routes={project_url(row["original_url"]) for row in rows}
        put("next-slice-dedup.json",{"before_current_verdict_dedup":before,
                "matched_current_verdict_ids":already_finished,"remaining_archive_locators":len(rows),
                "alternate_locators_from_matching_native_metadata":alternatives})
    if name=="next-route-stock":
        rows=[r for r in rows if project_url(r["canonical_url"]) in next_routes]
    files[name]=[]
    for start in range(0,len(rows),step):
        path=folder/f"{name}-{start:05d}.ndjson.gz"
        text="".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows[start:start+step])
        path.write_bytes(gzip.compress(text.encode(),mtime=0))
        files[name].append(directory+"/"+path.name)
    files[name+"_count"]=len(rows)

rows=list(map(json.loads,(folder/"route-stock.ndjson").open()))
files["route-stock"]=[]
for start in range(0,len(rows),1800):
    path=folder/f"route-stock-{start:05d}.ndjson.gz"
    text="".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows[start:start+1800])
    path.write_bytes(gzip.compress(text.encode(),mtime=0))
    files["route-stock"].append(directory+"/"+path.name)
files["route-stock_count"]=len(rows)

files["prequeue-held"]=[directory+"/"+name for name in pilot["prequeue_hold_refs"]]
files["prequeue-held_count"]=sum(pilot["held_before_retrieval"].values())
assert pilot["prejoin_indexed_routes"]==files["archive-queue_count"]+files["prequeue-held_count"]

pop=files["population-novel_count"]
existing=next(u for u in old["platform_coverage"] if u["platform"]=="Kickstarter")
population_source="agent-work/research/crowdfunding/project-throughput/2026-12-20-172507-launch-summary.json"
census_source="agent-work/research/crowdfunding/project-throughput/2026-12-22-092442-crowdfunding-source-recovery/population-minimum.json"
if pop:
    put("population-update.json",{
        "adjustment":pop,"platforms":{"Kickstarter":{"previous_minimum":existing["minimum_known"],
        "new_minimum":existing["minimum_known"]+pop,"new_launch_identity_refs":files["population-novel"],
        "exact_native_census_ref":population_source,"population_earliest_census_supplement":census_source,
        "comparison":"In-scope launch from the archived first-party page with canonical route, original numeric ID and named launch dates. Subtract the complete stocked baseline native membership by original year. Unkeyed supplements exist for 2010–2012 and 2016, so new candidates outside the indexed membership for those years remain held."}}})

def years_from(*names):
    counts={}
    for name in names:
        for row in map(json.loads,(folder/name).open()):
            year=row["launch_utc"][:4]
            counts[year]=counts.get(year,0)+1
    return counts

put("launch-years.json",{"new_saved_verdicts":years_from(*decision_ledgers),
                         "new_verified_population":years_from("population-novel.ndjson"),
                         "still_open_with_native_source":years_from("kickstarter-wayback-holds.ndjson"),
                         "native_population_baseline_ref":population_source,
                         "yearly_census_extension_ref":census_source})
put("archive-cursor.json",{
    "original_queue":pilot, "original_queue_sha256":sha256((folder/"archive-queue.ndjson").read_bytes()).hexdigest(),
    "attempt_ref_counts":files, "untouched_by_type":untouched_by_type, "cutoff_exclusive_utc":"2026-12-04",
    "launch_years_ref":directory+"/launch-years.json",
    "next_source_selection_audit":directory+"/archive-queue-audit.json",
    "preceding_archive_cursor":preceding_archive_cursor,
    "note":"The source archive census is limited to complete CDX response rows and a canonical campaign path or its public description subpage. The unjoined index is an inventory of addresses only. They are outside the verified known population until separately reconciled."})
put("inputs.json",{"previous":previous,"digest_recovery_queue_preparation":preceding_archive_cursor,"recent_route_queue_preparation":directory+"/prepare_tail_from_prior_cursor.py","route_index":directory+"/archive-queue-audit.json",
    "queue_preparation":directory+"/archive-queue-audit.json","CDX_public_index":"https://web.archive.org/cdx/search/cdx",
    "source_windows":["Original blank-description captures with independently stocked native IDs, followed by untouched 2021–2023 archived description locators from the published previous cursor."],
    "exact_CDX_requests_program":[preceding_archive_cursor,preceding_archive_cursor],
    "additional_public_description_index_probe":directory+"/enriched-queue-audit.json" if (folder/"enriched-queue-audit.json").exists() else None,
    "retained_archive_identity_audit":directory+"/archive-queue-audit.json",
    "identity_requirement":"An embedded original Kickstarter project record with exact native ID, canonical route, launched_at and public status. For a route already joined to retained native stock, an exact original title and route match can also establish identity.",
    "selection_comparison":directory+"/archive-queue-audit.json",
    "queue_predecessor_cursors":[preceding_archive_cursor],
    "archived_route_allowlist":"Query-free original canonical Kickstarter project paths and query-free Archive.org redirects.",
    "source_attempts":files["source-attempts"],
    "recovery_attempts":files["parser-recovery-attempts"],
    "recovery_reader":directory+"/recover_legacy_description.py",
    "original_early_CDX_requests":preceding_archive_cursor,
    "unresolved_native_source_rows":[directory+f"/kickstarter-wayback-holds-{i}.ndjson.gz" for i in range(0, sum(1 for _ in (folder/"kickstarter-wayback-holds.ndjson").open()),300)],
    "capture_program":directory+"/kickstarter_wayback.py",
    "screening":directory+"/adjudicate_wayback.py","native_population_source":population_source,"population_supplement":census_source,
    "CDX_preflight_result":directory+"/archive-queue-audit.json",
    "partitioned_source_transport":"agent-work/research/crowdfunding/project-throughput/2026-12-28-035443-crowdfunding-70-kickstarter-second-prefix-archive/partitioned-transport.ndjson",
    "major_source_comparison":directory+"/archive-queue-audit.json",
    "stocked_original_frame_ref":"agent-work/research/crowdfunding/project-throughput/2026-12-27-200320-crowdfunding-70-kickstarter-language-offers/inputs.json"})
next_cursor=files["untouched-captures_count"]
followup_count=files["next-capture-queue_count"]
cont=(f"Continue {next_cursor} unattempted canonical archive routes from the exact published cursor. "
      "Read native ID, canonical route and exact launch time from original archived metadata before adjudication." if next_cursor else
      "This published retained archive queue is exhausted. Review the already indexed additional archives if their creator texts are retrievable.")
if pilot.get("orphaned_older_blank_story_hold_count"):
    cont=("The 2021–2023 archived tail is complete. Continue with larger, separately stocked original creator fields. "
          f"The preceding {pilot['orphaned_older_blank_story_hold_count']} older blank-story captures remain awaiting new textual evidence. "
          f"See {preceding_archive_cursor}.")
if pilot.get("pilot_after_retrieval"):
    remaining_recent=untouched_by_type["fresh_routes"]
    blank_legacy=untouched_by_type["original_description_recovery"]
    if remaining_recent:
        cont=(f"Continue the {remaining_recent} unattempted later archived creator pages from the saved exact cursor. "
              f"The {blank_legacy} old blank-story addresses remain separately held pending a richer source or a verified parser input.")
    else:
        cont=(f"The later source queue is exhausted. Hold the {blank_legacy} old blank-story addresses pending a richer source "
              "or verified extraction method; compare other ready primary corpora before repeating them.")
if followup_count:
    cont+=f" Next, screen {followup_count} disjoint public description locators for stock-matched early launches."
    put("followup-capture-cursor.json",{
        "inventory_metadata":directory+"/inputs.json",
        "safe_new_route_locators":followup_count,"row_refs":files["next-capture-queue"],
        "source_audit":directory+"/enriched-queue-audit.json",
        "native_route_stock_refs":files["next-route-stock"],
        "dedup_after_current_batch":directory+"/next-slice-dedup.json",
        "preparation_code":directory+"/join_unmatched_cdx.py",
        "next_step":"Resolve previously credited native IDs and verified aliases using this newly saved checkpoint before retrieval. Compare original description and verdict yield against the untouched early archive queue."})
additional_unjoined=files["pending-native-join_count"]
if additional_unjoined:
    pending_rows=map(json.loads,(folder/"pending-native-join.ndjson").open())
    capture_months=Counter(row["capture"][:6] for row in pending_rows)
    windows={
        "late_2012_public_capture_routes":sum(n for month,n in capture_months.items() if "201209"<=month<="201212"),
        "early_2015_public_capture_routes":sum(n for month,n in capture_months.items() if "201501"<=month<="201503"),
        "2017_to_2018_public_capture_routes":sum(n for month,n in capture_months.items() if "201701"<=month<="201812"),
    }
    put("next-source-comparison.json",{"archive_address_inventory":files["pending-native-join"],
        "previous_stock_matched_archive":preceding_archive_cursor,
        "routes_by_capture_month":dict(sorted(capture_months.items())),"priority_windows":windows,
        "ordering":"Finish any unattempted captures in this released batch first. In the remainder compare creator story and deduplicated decision yield in late 2012 and early 2015 against the preceding stock-matched cursor. Known unresolved 2010–2012 census members still require exact population evidence."})
    cont+=f" Then use {additional_unjoined} additional untouched locators, by comparing {windows['2017_to_2018_public_capture_routes']} indexed 2017–2018 addresses against alternative retained corpora. Validate native ID, actual launch date and already-credited status before counting a decision."
legacy_backlog=files["legacy-description-backlog_count"]
if legacy_backlog:
    cont+=f" Reopen {legacy_backlog} previously held original snapshots when the corrected reader can recover the source descriptions."
    put("legacy-description-backlog.json",{
        **json.loads((folder/"legacy-description-backlog.json").read_text()),
        "source_row_refs":files["legacy-description-backlog"],
        "recovery_method_ref":directory+"/recover_legacy_description.py"})
stock_audit=folder/"fixed-physical-audit.json"
stock_ledger=folder/"kickstarter-fixed-physical-decisions.ndjson"
stock_count=sum(1 for _ in stock_ledger.open()) if stock_ledger.exists() else 0
if stock_count:
    put("stocked-offer-input.json",{"source_frame":"agent-work/research/crowdfunding/project-throughput/2026-12-27-195957-crowdfunding-70-stocked-2018-2020/inputs.json",
        "source_file":"guarded-input.ndjson", "counts_after_native_replay":stock_count,
        "screen":"screen_fixed_physical.py","rule_file":"fixed_physical_scope.py",
        "quality_audit":"fixed-physical-audit.json"})
stocked=folder/"kickstarter-stocked-products-decisions.ndjson"
if stocked.exists():
    saved=sum(1 for _ in stocked.open())
    notes_stock=f"По сохранённым оригинальным заголовкам и описаниям Kickstarter добавлено {saved} решений. Для каждого сохранены конкретный продукт, независимая деталь назначения или изготовления и исходная строка. [Проверка правил и выборка](explicit-stocked-format-audit.json)."
else:
    notes_stock=""
put("method.json",{"method_audit":{"Kickstarter":"Native ID, launch date and route are established from the original metadata or corroborated by the retained stock and matching archived title, route and launch witness. Creator story, the title and description of a native pledge tier or a direct attributable pitch establishes the funded deliverable. Hold identity conflicts, interactive formats with unclear scope and regional claims that lack primary verification."},
 "updates":{"kickstarter":{"next":cont,"new_wayback_archive_cursor":directory+"/archive-cursor.json"}},
 "boomstarter_reopened_archive_holds":directory+"/stocked-source-audit.json" if (folder/"stocked-source-audit.json").exists() else None})
regional_file=folder/"regional-review.json"
regional=json.loads(regional_file.read_text()) if regional_file.exists() else {}
included=regional.get("included_relevant_offer_by_id",{})
credited_inclusions={native:row for native,row in included.items() if int(native) in current_native_ids}
primary_panel=list(map(json.loads,(folder/"kickstarter-primary-confirmed-decisions.ndjson").open()))
put("material-checks.json",{
    "confirmed_new_hexcrawl_signals":len(primary_panel)+sum(
        r.get("signal_type") in {"regional_hex_rules","hex_travel_rules_supplement","played_regional_hexcrawl_program"}
        for r in credited_inclusions.values()),
    "confirmed_regional_hex_map_accessories":sum(r.get("signal_type")=="regional_hex_mapping_accessory" for r in credited_inclusions.values()),
    "confirmed_inclusion_ids":sorted(credited_inclusions),
    "primary_campaign_review":directory+"/regional-review.json",
    "woin_core_evidence":directory+"/woin-core-evidence.json" if (folder/"woin-core-evidence.json").exists() else None,
    "mixed_event_evidence":directory+"/mad-lands-event-evidence.json" if "338088108" in included else None,
    "regional_source_review":directory+"/regional-review.json",
    "needs_future_primary_followup":directory+"/archive-cursor.json","scope_audit":directory+"/archive-scope-audit.json"})
azamar_evidence=folder/"azamar-primary-evidence.json"
if azamar_evidence.exists():
    material=json.loads((folder/"material-checks.json").read_text())
    material["two_azamar_launches_and_original_publisher_map"]=directory+"/"+azamar_evidence.name
    put("material-checks.json",material)
early_maps=folder/"early-campaign-map-evidence.json"
if early_maps.exists():
    material=json.loads((folder/"material-checks.json").read_text())
    material["historical_shadowlands_quantum_map_sources"]=directory+"/"+early_maps.name
    put("material-checks.json",material)
cavemaster_proof=folder/"cavemaster-primary-evidence.json"
if "604811557" in included and cavemaster_proof.exists():
    material=json.loads((folder/"material-checks.json").read_text())
    material["confirmed_cavemaster_core_map_and_travel"]=directory+"/"+cavemaster_proof.name
    put("material-checks.json",material)
observed_transport={k:v for k,v in audit["transport"].items()
                    if k.startswith(("HTTP Error","<urlopen error","redirect_")) or "timed out" in k}
put("end-of-stage.json",{"status":"checkpoint_saved_target_pending",
    "run_id":directory.split("/")[-1],"stage":"crowdfunding_70_kickstarter_wayback",
    "last_successful_step":"Recovered and cross-checked first-party Kickstarter campaign identities and campaign offers.",
    "failed_operation":{"tool":"HTTPS archival read","action":"Read public query-free Kickstarter snapshots",
      "locator":directory+"/archive-cursor.json"},"observed_error":observed_transport,
    "cause_status":"unknown" if observed_transport else "not_applicable",
    "stop_reason":"Completion of the archived route tranche" if not next_cursor else "Stage cutoff with an exact unattempted archive cursor",
    "started_at":started,"recorded_at":recorded,"needs_owner_action":False,"resume":cont,
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/archive-cursor.json"]})
def n(number):
    return f"{number:,}".replace(",","\u202f")
notes=[notes_stock,
    f"При сверке {n(pilot['prejoin_indexed_routes'])} архивных адресов исключено {n(files['prequeue-held_count'])} уже прочитанных источников и зачтённых ID. Источник метаданных сопоставил {n(pilot['stock_matched'])} оставшихся адресов с нативными ID. [Сверка очереди](archive-queue-audit.json).",
    f"Kickstarter. Нативный ID и дата старта подтверждены по архивным страницам для {n(audit['native_projects_after_fetch'])} запусков. Уже учтённых запусков среди них — {n(audit['held_or_prior_by_reason'].get('prior_verdict',0))}. [Курсор и доказательства](archive-cursor.json).",
    "Short Order Heroes: Locations. Правило кампании предлагает вытянуть два признака и применить их к типу места, в том числе при наполнении дикой местности. Сетка и выпуск колоды не подтверждены. Это отдельный запуск, без переноса спонсорств с базовой игры. [Первоисточник и процедура](regional-review.json)." if "1538240146" in regional.get("included_relevant_offer_by_id",{}) else "",
    "Encounter Dice. В первоначальной кампании описаны запланированные наборы для разных типов местности. На странице сентябрьского NPC Pack зафиксированы 145 валовых спонсорств. Эти спонсорства относятся к кампании NPC Pack. Доставка наборов местности остаётся открытой. [Первоисточники](primary-scope-holds.json)." if "658380963" in regional.get("scope_holds_by_id",{}) else "",
    "Нативный ID первой кампании ACKS сопоставлен с прежней записью о 246 валовых спонсорствах и выпуске первой редакции. Кампания ACKS II учитывается отдельно. [Источники и дедупликация](regional-review.json)." if "1263995482" in regional.get("already_documented_relevant_offers_by_id",{}) else "",
    f"Из подтверждённых оригинальных запусков {n(pop)} добавлены в известный объём. Сверка выполнена по нативным ID с годовыми выгрузками. [Пополнение знаменателя](population-update.json)." if pop else "Для знаменателя Kickstarter дополнительных запусков с подтверждённым отличием от известного состава архивов не установлено.",
    f"В очереди остаются {n(next_cursor)} адресов. Из них {n(untouched_by_type['fresh_routes'])} впервые поставлены на чтение и {n(untouched_by_type['original_description_recovery'])} ждут извлечения описания из прежнего снимка. [Точное продолжение](archive-cursor.json)." if next_cursor else "Опубликованная очередь этого прохода исчерпана. Для недоступных страниц и спорных карточек сохранены причины. [Курсор](archive-cursor.json).",
    f"В следующую очередь поставлены {n(followup_count)} архивных страниц раннего периода, сопоставленных по сохранённым полям. Адреса сверены с сохранёнными нативными ID. Сами страницы ещё предстоит разобрать. [Очередь](followup-capture-cursor.json)." if followup_count else "",
    f"Ещё {n(additional_unjoined)} архивных адресов остаются в резерве. Для них предстоит подтвердить ID и дату запуска. [Инвентарь](archive-cursor.json)." if additional_unjoined else "",
    "На четырёх снимках 2015 года с совпавшей контрольной суммой вместо исходного описания показана лента обновлений автора. Эти тексты в поле описания не включены. [Проверка разметки](layout-2015-updates-probe.json)." if (folder/"layout-2015-updates-probe.json").exists() else "",
    f"В сохранённых выгрузках подтверждены ещё {stock_count} кампаний с конкретными физическими товарами и художественными наборами. Связанные правила и смешанные лоты оставлены для отдельной проверки. [Источники и критерии](stocked-offer-input.json)." if stock_count else "",
    "Numenera. Отдельная кампания Christopher West включала двустороннюю гекс-карту для нанесения открытий. 829 валовых спонсорств относятся ко всей кампании, где также предлагалась карта города Qi. Число получателей гекс-карты неизвестно. [Лоты и доказательства](regional-review.json)." if "34763826" in credited_inclusions else "",
    "World of Calidar. Для выпущенного In Stranger Skies картограф подтвердил региональную гекс-карту Meryath. У всей кампании 397 валовых спонсорств. В более позднем Beyond the Skies она фигурирует как дополнение из прежнего тиража. Данных о числе получателей карты нет. [Кампании и доказательства](regional-review.json)." if "679733356" in credited_inclusions else "",
    "Avalon Solo Adventure System. Подтверждена процедура движения по региональным гексам и учёта дневного пути в соло-дополнении для D&D 5e. Кампания дополнения получила 514 валовых спонсорств. Это свидетельство по отдельному соло-режиму. [Кампания и правила](regional-review.json)." if "163989446" in credited_inclusions else "",
    "Карты Hellfrost Atlas of the Frozen North для Savage Worlds подтверждены как результат отдельного сбора с 157 спонсорствами. Опубликованный пример карты Alantaris Isle показывает местность и маршруты без гекс-сетки. Охват остальных карт и процедур гекскроула остаётся открытым. [Сведения и первоисточники](regional-review.json)." if "1626796301" in regional.get("scope_holds_by_id",{}) else "",
    "Worldbox для Pathfinder. Кампания предлагала генерацию и редактирование региональной карты, масштабируемую гекс-сетку и инструменты наполнения. Kickstarter показывает 83 спонсорства. Последнее обновление называется Refunds. Выпуск инструмента остаётся неподтверждённым. [Сведения и первоисточники](regional-review.json)." if "1624038194" in regional.get("included_relevant_offer_by_id",{}) else "",
    "Admoxin предлагает текстовую ролевую игру с модераторами и иллюстрацию карты мира без гексовой сетки. Интерактивность карты указана в дополнительной цели финансирования. [Материалы кампании](regional-review.json)." if "454009721" in regional.get("non_target_scope_by_id",{}) else "",
    "У MEGAcquire GOLD гексы задают позиции компаний в экономической настольной игре. В открытом лоте World Map Conversion Kit идёт с прежним тиражом. [Первичные материалы](regional-review.json)." if "1534693397" in regional.get("non_target_scope_by_id",{}) else "",
]
if azamar_evidence.exists():
    notes.append("У двух запусков Azamar 2010 года подтверждены разные нативные ID. В выпущенном Player’s Guide карта мира без сетки, а отдельные планы относятся к городам. В проверенных разделах книги региональная гекс-процедура не подтверждена. [Архив кампаний и издание](azamar-primary-evidence.json).")
if early_maps.exists():
    notes.append("По Shadowlands подтверждена авторская карта Sæmyyr с координатной сеткой. У кампании 2011 года 120 валовых спонсорств, у отдельного сбора путеводителя 2013 года — 469. Для Quantum RPG подтверждены 580 валовых спонсорств и обещанная карта мира по взносам от $35. Выпуск этой карты и её геометрия остаются открытыми. [Кампании, лоты и источники](early-campaign-map-evidence.json).")
if early_maps.exists():
    notes.append("В архиве Mystery Men! подтверждена настольная НРИ о супергероях и финансирование иллюстраций. В авторском материале Shore City подготовлены городские районы и таблицы происшествий для патрулей. У Age Past подтверждены 72 спонсорства и карты мира для печати в составе заявленного проекта. Применение региональных гексов в исходных редакциях требует дополнительных источников. [Материалы авторов и кампаний](early-campaign-map-evidence.json).")
legacy_identity_probe=folder/"legacy-identity-layout-probe-v2.json"
if legacy_identity_probe.exists():
    legacy=json.loads(legacy_identity_probe.read_text())
    notes.append(f"В пробе старой разметки подтвердились контрольные суммы {n(legacy['verified_asset_count'])} страниц. На них обнаружены блоки описания, но не найдена совместная привязка к нативному ID и дате запуска. [Проверка разметки](legacy-identity-layout-probe-v2.json).")
if "604811557" in included and cavemaster_proof.exists():
    notes.append("**Cavemaster.** В выпущенной основной книге подтверждены региональная гекс-карта в четырёх частях, указания по наполнению окрестностей и учёт дневного перехода по гексам. Во вводном приключении процедура используется для двух групп на одной карте. Базовый сбор получил 65 валовых спонсорств. [Кампания и страницы правил](cavemaster-primary-evidence.json).")
recent_audit=folder/"recent-attempt-audit.json"
if recent_audit.exists():
    recent=json.loads(recent_audit.read_text())
    recent_natives={r["native_id"] for r in map(json.loads,(folder/"recent-results.ndjson").open()) if r.get("native_id")}
    recent["saved_verdicts"]=len(recent_natives & current_native_ids)
    put("recent-attempt-audit.json",recent)
    notes.append(f"В пробе по 2021–2023 годам запрошены {n(recent['attempted'])} адресов и сохранены {n(recent['saved_verdicts'])} решений. Полных авторских описаний извлечено {n(recent['native_with_original_story'])}. [Результат пробы](recent-attempt-audit.json) · [Независимые первоисточники](recent-primary-offer-evidence.json).")
if "338088108" in included:
    notes.append("Into the Mad Lands. Организатор подтвердил проведение гекскроул-сессий Forbidden Lands. У общего сбора 53 валовых спонсорства, в программе также был B/X Old School Essentials. Распределение лотов по системам неизвестно. [Источники](mad-lands-event-evidence.json).")
ulule_audit=folder/"ulule-budget-acceptance.json"
if ulule_audit.exists():
    screened=json.loads(ulule_audit.read_text())
    saved=sum(1 for _ in (folder/"ulule-original-budget-items-decisions.ndjson").open())
    notes.append(f"Ulule. Из {n(screened['screened_original_native_ids'])} ранее открытых запусков сохранено {n(saved)} решений после сверки заявленной работы и оригинальных расходов. В эту партию входят образовательные материалы, издания, выставки и другие конкретные работы. [Аудит](ulule-budget-acceptance.json).")
    notes.append("У Les Trahisons de Ca’hern подтверждён печатный роман с картой в составе лота. У PNJ Volume3 видеоигровые задания фигурируют в сюжете печатной манги. У двух дополнений Pendragon подтверждён состав, сценарии остаются открыты до проверки гекс-сетки и правил исследования. [Первоисточники](ulule-primary-case-review.json).")
stock_path=folder/"kickstarter-scoped-production-decisions.ndjson"
if stock_path.exists():
    extra=len(stock_path.read_text().splitlines())
    if extra:
        notes.append(f"Сохранённые первичные карточки позволили вынести ещё {n(extra)} решений по ранее открытым запускам. Основание каждой строки — заявленная работа и подтверждение конкретного формата выпуска. [Примеры и источники](stocked-production-audit.json).")
platform_supplement={
    "Boomstarter":folder/"boomstarter-concrete-offer-decisions.ndjson",
    "Ulule":folder/"ulule-original-budget-items-decisions.ndjson",
}
for platform,path in platform_supplement.items():
    if path.exists() and (count:=sum(1 for _ in path.open())):
        notes.append(f"{platform}. Из сохранённых описаний добавлено {n(count)} решений по сборам на конкретное оборудование и очные услуги. [Проверка источников](stocked-source-audit.json) · [Ручная проверка назначения](archived-service-context-review.json).")
if (folder/"woin-core-evidence.json").exists():
    notes.append("В базовых правилах O.L.D. подтверждены перемещение по пяти-мильным гексам и поиск скрытых мест по таблице гекса. Общая кампания O.L.D. и N.E.W. собрала 995 валовых спонсорств. Количество получателей каждого свода правил неизвестно. [Оригинальные источники](woin-core-evidence.json).")
if "957361751" in credited_inclusions:
    notes.append("У Tegel Manor Returns! подтверждена выпущенная нумерованная гекс-карта окрестностей и описания мест и встреч в главе о деревне. У кампании 1 355 валовых спонсорств. География карты подтверждена, связка всех гексов с описаниями требует полного текста главы. [Кампания и карта](regional-review.json).")
if "778989640" in credited_inclusions:
    notes.append("Англоязычная Adventures in the East Mark — Red Box рекомендует готовить карту местности в одном из трёх масштабов. Гекс-сетка предусмотрена как один из вариантов разметки. Кампания перевода получила 427 валовых спонсорств. [Кампания и правила](regional-review.json).")
recovery_log=folder/"parser-recovery-attempts.ndjson"
if recovery_log.exists():
    recovery_rows=[json.loads(line) for line in recovery_log.open()]
    recovered=sum(row["status"]=="recovered_from_original_html" for row in recovery_rows)
    put("legacy-description-recovery.json",{"attempted_original_html":len(recovery_rows),
        "read_full_descriptions":recovered,"attempt_refs":files["parser-recovery-attempts"],
        "witness":"Public archive HTML using js-full-description; native ID and content SHA-256 must equal the initial read.",
        "code":directory+"/recover_legacy_description.py"})
    notes.append(f"В старом HTML Kickstarter восстановлены {n(recovered)} описаний из {n(len(recovery_rows))} повторно прочитанных страниц. Совпадение ID и контрольной суммы проверено до использования текста. [Доказательства](legacy-description-recovery.json).")
reconstruction_attempts=0
reconstruction_recoveries=0
reconstruction_decided_ids=set()
for line in (folder/"retrieved-results.ndjson").open():
    if not line.endswith("\n"):
        continue
    row=json.loads(line)
    if not (expected := row.get("expected_capture_sha256")):
        continue
    reconstruction_attempts+=1
    if row.get("error"):
        continue
    assert row["source_sha256"]==expected and row["native_id"]==row["frame_native_id"] and row["story"]
    reconstruction_recoveries+=1
    if row["native_id"] in current_native_ids:
        reconstruction_decided_ids.add(row["native_id"])
if reconstruction_attempts:
    put("original-description-reconstruction.json",{
        "attempts":reconstruction_attempts,"original_author_descriptions":reconstruction_recoveries,
        "distinct_natives_with_saved_decisions":len(reconstruction_decided_ids),
        "reconstructed_but_unresolved_or_already_decided":reconstruction_recoveries-len(reconstruction_decided_ids),
        "verified_source_attempts":[directory+"/"+Path(ref).name for ref in files["source-attempts"]],
        "guard":"Original response SHA-256 and campaign native ID must equal the first saved read. A recovered description alone does not count as a verdict."})
    notes.append(f"Из {n(reconstruction_attempts)} прежних снимков восстановлены {n(reconstruction_recoveries)} описаний. По {n(len(reconstruction_decided_ids))} из этих кампаний сохранены решения. [Сверка с оригиналами](original-description-reconstruction.json).")
if (folder/"recent-identity-layout-probe.json").exists():
    diagnostics=json.loads((folder/"recent-identity-layout-probe.json").read_text())
    exact=[item for item in diagnostics["findings"] if item["result"]=="exact_body_digest"]
    same=sum(item.get("same_canonical_route",False) for item in exact)
    notes.append(f"В пробе недостающей нативной разметки контрольная сумма совпала у {n(len(exact))} из {n(diagnostics['sample_size'])} снимков. Каноническая ссылка исходной кампании на этих страницах подтверждена в {n(same)} случаях. Адреса без пары ID и даты остаются открытыми. [Проверка разметки](recent-identity-layout-probe.json).")
if decision := pilot.get("pilot_after_retrieval"):
    notes.append(f"В пробе из {n(decision['older_equal_digest_attempts'])} прежних снимков не восстановлено ни одного авторского описания. Приоритет перешёл к отдельной очереди страниц 2021–2023. [Результаты пробы и изменение порядка](archive-queue-audit.json).")
if inherited := pilot.get("previous_legacy_description_cursor"):
    comparison=json.loads((folder/"legacy-cursor-comparison.json").read_text())
    remaining=comparison["unattempted_before_fresh_id_replay"]
    cont+=f" A separate saved legacy-description backlog has {remaining} eligible-for-replay snapshots before filtering current credited native IDs. See {directory}/legacy-cursor-comparison.json."
    notes.append(f"Для следующего прохода есть {n(remaining)} ещё не перечитанных архивных страниц с сохранённым ID и контрольной суммой тела. {n(comparison['already_attempted_at_exact_digest'])} прежних попыток исключены. [Сверка курсора](legacy-cursor-comparison.json).")
    method=json.loads((folder/"method.json").read_text())
    method["updates"]["kickstarter"]["next"]=cont
    method["updates"]["kickstarter"]["legacy_recovery_cursor"]=directory+"/legacy-cursor-comparison.json"
    put("method.json",method)
    end=json.loads((folder/"end-of-stage.json").read_text())
    end["resume"]=cont
    put("end-of-stage.json",end)
(folder/"story-report.txt").write_text("\n\n".join(note for note in notes if note)+"\n")
put("archive-publication-extra.json",{"gzip_refs":[p for k,v in files.items() if not k.endswith("_count") for p in v]})
