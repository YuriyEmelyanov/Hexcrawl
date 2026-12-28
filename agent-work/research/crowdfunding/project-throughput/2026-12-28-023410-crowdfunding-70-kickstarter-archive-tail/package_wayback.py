"""Write the archived source cursor and attributable known-population additions."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
directory,previous,started,recorded=sys.argv[2:6]
previous_cut=Path("batch70/repo")/previous
old=json.loads(previous_cut.read_text())
audit=json.loads((folder/"archive-scope-audit.json").read_text())
pilot=json.loads((folder/"archive-queue-audit.json").read_text())

def put(file,record):
    (folder/file).write_text(json.dumps(record,ensure_ascii=False,indent=2)+"\n")

files={}
current_native_ids={r["native_id"] for r in map(json.loads,(folder/"kickstarter-wayback-decisions.ndjson").open())}
for name,step in (("archive-queue",1350),("source-attempts",850),("untouched-captures",1300),("population-novel",500),("next-capture-queue",1250),("kickstarter-wayback-holds",750)):
    source=folder/(name+".ndjson")
    rows=list(map(json.loads,source.open())) if source.exists() else []
    if name=="next-capture-queue":
        before=len(rows)
        rows=[r for r in rows if r.get("frame_native_id") not in current_native_ids]
        put("next-slice-dedup.json",{"before_current_verdict_dedup":before,
                "matched_current_verdict_ids":before-len(rows),"remaining_archive_locators":len(rows)})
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

def years_from(name):
    counts={}
    for row in map(json.loads,(folder/name).open()):
        year=row["launch_utc"][:4]
        counts[year]=counts.get(year,0)+1
    return counts

put("launch-years.json",{"new_saved_verdicts":years_from("kickstarter-wayback-decisions.ndjson"),
                         "new_verified_population":years_from("population-novel.ndjson"),
                         "still_open_with_native_source":years_from("kickstarter-wayback-holds.ndjson"),
                         "native_population_baseline_ref":population_source,
                         "yearly_census_extension_ref":census_source})
put("archive-cursor.json",{
    "original_queue":pilot, "original_queue_sha256":sha256((folder/"archive-queue.ndjson").read_bytes()).hexdigest(),
    "attempt_ref_counts":files, "cutoff_exclusive_utc":"2026-12-04",
    "launch_years_ref":directory+"/launch-years.json",
    "next_source_selection_audit":directory+"/archive-queue-audit.json",
    "note":"The source archive census is limited to complete CDX response rows and a canonical campaign path or its public description subpage."})
put("inputs.json",{"previous":previous,"route_index":directory+"/archive-queue-audit.json",
    "queue_preparation":directory+"/prepare_variant_route_frame.py","CDX_public_index":"https://web.archive.org/cdx/search/cdx",
    "source_windows":["CDX captures of original campaign description subpages, 2015–2025"],
    "exact_CDX_requests_program":directory+"/query_page_variants.py",
    "early_identity_fallback_stock_audit":directory+"/archive-queue-audit.json",
    "early_identity_fallback_stock":files["route-stock"],
    "queue_predecessor_cursors":[str(previous_cut.parent.relative_to(Path("batch70/repo")))+"/archive-cursor.json"],
    "archived_route_allowlist":"Query-free original canonical Kickstarter project paths and query-free Archive.org redirects.",
    "source_attempts":files["source-attempts"],"unresolved_native_source_rows":files["kickstarter-wayback-holds"],
    "capture_program":directory+"/kickstarter_wayback.py",
    "screening":directory+"/adjudicate_wayback.py","native_population_source":population_source,"population_supplement":census_source,
    "CDX_preflight_result":directory+"/archive-queue-audit.json",
    "additional_early_requests":directory+"/query_early_description_windows.py",
    "additional_early_transport":str(previous_cut.parent.relative_to(Path("batch70/repo")))+"/early-cdx-transport.log",
    "stocked_original_frame_ref":"agent-work/research/crowdfunding/project-throughput/2026-12-27-200320-crowdfunding-70-kickstarter-language-offers/inputs.json"})
next_cursor=files["untouched-captures_count"]
followup_count=files["next-capture-queue_count"]
cont=(f"Continue {next_cursor} unattempted canonical archive routes from the exact published cursor. "
      "Prioritize unmatched early routes after native ID reconciliation." if next_cursor else
      "This published archive queue is exhausted. Use the stocked unreviewed archive texts or a new deduplicated primary capture list. Check native overlaps against the updated ledger.")
if followup_count:
    cont+=f" Next, screen {followup_count} disjoint public description locators from the supplemental early windows."
    put("followup-capture-cursor.json",{
        "inventory_metadata":"agent-work/research/crowdfunding/project-throughput/2026-12-27-215809-crowdfunding-70-kickstarter-early-source/inputs.json",
        "safe_new_route_locators":followup_count,"row_refs":files["next-capture-queue"],
        "source_audit":directory+"/next-capture-queue-audit.json",
        "dedup_after_current_batch":directory+"/next-slice-dedup.json",
        "preparation_code":directory+"/prepare_early_description_queue.py",
        "next_step":"Resolve previously credited native IDs and verified aliases using this newly saved checkpoint before retrieval. Resume the known uncredited early years first."})
stock_audit=folder/"fixed-physical-audit.json"
stock_ledger=folder/"kickstarter-fixed-physical-decisions.ndjson"
stock_count=sum(1 for _ in stock_ledger.open()) if stock_ledger.exists() else 0
if stock_count:
    put("stocked-offer-input.json",{"source_frame":"agent-work/research/crowdfunding/project-throughput/2026-12-27-195957-crowdfunding-70-stocked-2018-2020/inputs.json",
        "source_file":"guarded-input.ndjson", "counts_after_native_replay":stock_count,
        "screen":"screen_fixed_physical.py","rule_file":"fixed_physical_scope.py",
        "quality_audit":"fixed-physical-audit.json"})
put("method.json",{"method_audit":{"Kickstarter":"Exact native ID, original launch date and original canonical route established by the archived campaign page. Funding evidence from creator story, original rewards or direct attributable pitch. Hold conflicts."},
 "updates":{"kickstarter":{"next":cont,"new_wayback_archive_cursor":directory+"/archive-cursor.json"}}})
regional_file=folder/"regional-review.json"
regional=json.loads(regional_file.read_text()) if regional_file.exists() else {}
included=regional.get("included_relevant_offer_by_id",{})
confirmed_ids={str(i) for i in current_native_ids}
put("material-checks.json",{"confirmed_new_hexcrawl_signals":int("806356227" in included and "806356227" in confirmed_ids),
    "confirmed_regional_map_tool_offers":int("1624038194" in included and "1624038194" in confirmed_ids),
    "confirmed_scope_verdict_ids":sorted(set(included)&confirmed_ids),
    "regional_source_review":directory+"/regional-review.json",
    "needs_future_primary_followup":directory+"/archive-cursor.json","scope_audit":directory+"/archive-scope-audit.json"})
observed_transport={k:v for k,v in audit["transport"].items()
                    if k.startswith("HTTP Error") or "timed out" in k or k.startswith("redirect_")}
put("end-of-stage.json",{"status":"checkpoint_saved_target_pending",
    "run_id":directory.split("/")[-1],"stage":"crowdfunding_70_kickstarter_wayback",
    "last_successful_step":"Recovered and cross-checked first-party Kickstarter campaign identities and campaign offers.",
    "failed_operation":{"tool":"HTTPS archival read","action":"Read public query-free Kickstarter snapshots",
      "locator":directory+"/archive-cursor.json"},"observed_error":observed_transport,
    "cause_status":"unknown" if observed_transport else "not_applicable",
    "stop_reason":"Completion of the archived route tranche" if not next_cursor else "Launch time boundary with intact archived-route cursor",
    "started_at":started,"recorded_at":recorded,"needs_owner_action":False,"resume":cont,
    "saved_results":[directory+"/summary.json",directory+"/report.md",directory+"/archive-cursor.json"]})
def n(number):
    return f"{number:,}".replace(",","\u202f")
notes=[
    f"Kickstarter. В архиве подтверждены нативный ID и дата старта для {n(audit['native_projects_after_fetch'])} запусков. Предыдущие решения и конфликтные записи отсеяны до подсчёта. [Курсор и доказательства](archive-cursor.json).",
    f"Из подтверждённых оригинальных запусков {n(pop)} добавлены в известный объём. Сверка выполнена по нативным ID с годовыми выгрузками. [Пополнение знаменателя](population-update.json)." if pop else "Для знаменателя Kickstarter дополнительных запусков с подтверждённым отличием от известного состава архивов не установлено.",
    f"В опубликованной очереди ещё {n(next_cursor)} непроверенных адресов. [Точное продолжение](archive-cursor.json)." if next_cursor else "Опубликованная очередь этого прохода исчерпана. Для недоступных страниц и спорных карточек сохранены причины. [Курсор](archive-cursor.json).",
    f"В следующую очередь поставлены {n(followup_count)} дополнительных архивных адресов. Окончательный дедуп будет по нативным ID после чтения. [Очередь](followup-capture-cursor.json)." if followup_count else "",
    f"В сохранённых выгрузках подтверждены ещё {stock_count} кампаний с конкретными физическими товарами и художественными наборами. Связанные правила и смешанные лоты оставлены для отдельной проверки. [Источники и критерии](stocked-offer-input.json)." if stock_count else "",
    "Advanced Fighting Fantasy 2e. В выпущенном дополнении Adventure Creation System подтверждены построение и наполнение региональной карты с областями примерно по 10 миль, в том числе по гексам. Kickstarter показывает 505 валовых спонсорств. Свидетельство применяется к сценариям создания и наполнения, а числовой результат рассматривается в v8 после порога. [Правила и кампания](regional-review.json)." if "806356227" in included and "806356227" in confirmed_ids else "",
    "Карты Hellfrost Atlas of the Frozen North для Savage Worlds подтверждены как результат отдельного сбора с 157 спонсорствами. Опубликованный пример карты Alantaris Isle показывает местность и маршруты без гекс-сетки. Охват остальных карт и процедур гекскроула остаётся открытым. [Сведения и первоисточники](regional-review.json)." if "1626796301" in regional.get("scope_holds_by_id",{}) else "",
    "Worldbox для Pathfinder. Кампания предлагала генерацию и редактирование региональной карты, масштабируемую гекс-сетку и инструменты наполнения. Kickstarter показывает 83 спонсорства. Последнее обновление называется Refunds. Выпуск инструмента остаётся неподтверждённым. [Сведения и первоисточники](regional-review.json)." if "1624038194" in regional.get("included_relevant_offer_by_id",{}) else "",
    "Admoxin предлагает текстовую ролевую игру с модераторами и иллюстрацию карты мира без гексовой сетки. Интерактивность карты указана в дополнительной цели финансирования. [Материалы кампании](regional-review.json)." if "454009721" in regional.get("non_target_scope_by_id",{}) else "",
    "У MEGAcquire GOLD гексы задают позиции компаний в экономической настольной игре. В открытом лоте World Map Conversion Kit идёт с прежним тиражом. [Первичные материалы](regional-review.json)." if "1534693397" in regional.get("non_target_scope_by_id",{}) else "",
]
(folder/"story-report.txt").write_text("\n\n".join(note for note in notes if note)+"\n")
put("archive-publication-extra.json",{"gzip_refs":[p for k,v in files.items() if not k.endswith("_count") for p in v]})
