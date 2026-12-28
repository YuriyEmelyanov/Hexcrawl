"""Render plain text reporting for a saved crowdfunding checkpoint."""
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
previous=Path(sys.argv[2])
source=json.loads((folder/"summary.json").read_text())
then=json.loads(previous.read_text())
throughput=source["project_throughput"]
launch=source["hourly_launch_delta"]
reviewed,known=throughput["reviewed_unique"],throughput["known_unique"]
platform_deltas=launch["platform_delta"]
def number(n):
    return f"{n:,}".replace(",","\u202f")
def percent(n,k,digits=5):
    q,r=divmod(n*100*10**digits//k,10**digits)
    return f"{q},{r:0{digits}d}"
base_denominator=then["project_throughput"]["known_unique"]
baseline=launch["reviewed_before"]
points=reviewed/known*100-baseline/base_denominator*100
lines=[
    "# Краудфандинг — продолжение до 70%","",
    f"Разобрано **{number(reviewed)} из {number(known)} известных уникальных запусков** ({percent(reviewed,known)}%). За запуск зафиксировано **{number(launch.get('unique_new_decisions',launch['reviewed_added']))}** решений. Изменение доли составило {f'{points:.5f}'.replace('.',',')} п.п.","",
    f"До 70% осталось **{number(throughput['target_remaining'])}**. Порог при текущем знаменателе — {number((7*known+9)//10)}. [Основание знаменателя](../"+throughput["known_unique_evidence_ref"].split("/project-throughput/")[-1]+").","",
    "| Площадка | Разобрано | Известно | Доля | Прирост за запуск |",
    "|---|---:|---:|---:|---:|",
]
for row in source["platform_coverage"]:
    platform=row["platform"]
    n,d=row["reviewed"],row["minimum_known"]
    platform_deltas[platform] = platform_deltas.get(platform,0) - launch.get("duplicates_removed_this_launch_by_platform",{}).get(platform,0)
    lines.append(f"| {platform} | {number(n)} | {number(d)} | {percent(n,d,2)}% | +{number(platform_deltas.get(platform,0))} |")
denominator_change=known-base_denominator
if denominator_change:
    lines.extend(["", f"Знаменатель вырос на {number(denominator_change)} после подтверждения ранее неизвестных запусков по нативным ID и датам. "
                       f"В начале запуска было известно {number(base_denominator)}."])
other=source["other_eight"]
lines.extend(["", f"На восьми площадках вне Kickstarter разобрано {number(other['reviewed'])} из {number(other['minimum_known'])} известных запусков ({percent(other['reviewed'],other['minimum_known'],2)}%).",""])
if (folder/"retrieval-summary.json").exists():
    cursor=json.loads((folder/"retrieval-summary.json").read_text())
    interval=cursor["queues"]["compact"]
    retry=cursor["retry_of_prior_unavailable"]
    recovered=cursor["previously_retrieved_funded_production_resolution"]["decisions"]
    chunk=interval["interval_end"]-interval["interval_start"]+1
    pilot=json.loads((folder/"warc-pilot-summary.json").read_text())
    lines.extend([
        f"Ulule. В основной очереди новых попыток {number(chunk)}, проверены позиции {number(interval['interval_start'])}–{number(interval['interval_end'])}. Повторный запрос вернул {retry['results'].get('retrieved',0)} ранее недоступных карточек, по {retry['decisions']} вынесены решения. По прежним отложенным карточкам подтверждены ещё {recovered} решения после сверки заявленной работы и расходов. [Курсор](retrieval-summary.json) · [Решения по годам](launch-years.json).","",
        "В материалах французской кампании **Things from the Flood** подтверждены две карты с прямоугольной сеткой и схема Кана. **Legendary Kingdoms — La vallée des Os** ведёт по пронумерованным параграфам и использует обзорную карту. Кампания *Elizabeth Tadara* финансировала художественный роман, а её карта иллюстрирует сюжет. Эти проекты исключены из доказательств спроса на гекскроул. [Первоисточники и решения](material-checks.json).","",
        f"Подготовлена очередь Kickstarter из 2 856 архивных кампаний с приоритетом 2010–2018. Проба подтвердила {pilot['valid_identity']} карточки из {pilot['sample_size']}. [Очередь](warc-queue-manifest.json) · [Проверка](warc-pilot-summary.json).","",
    ])
adjustment = source.get("coverage_adjustment")
if adjustment and launch.get("duplicate_counts_removed_from_prior_checkpoints"):
    corrected=launch["duplicate_counts_removed_from_prior_checkpoints"]
    lines.extend(["Сверка за запуск исключила **"+number(corrected)+"** повторных начислений. Чистое изменение числителя составило "+number(launch["net_reviewed_change"])+". [Предыдущая сверка](../2026-12-28-085250-crowdfunding-70-product-functions-and-archive/legacy-credit-audit.json) · [Сверка Gamefound](legacy-credit-audit.json).",""])
if (folder/"story-report.txt").exists():
    lines.extend([(folder/"story-report.txt").read_text().strip(),""])
lines.extend([
    "Пересчёт четырёх рейтингов v8 ожидает 70% охвата. [Контрольная точка](summary.json).","",
    "Закрытые ячейки краудфандинга — 42,48% (65 из 153, +0).","",
])
(folder/"report.md").write_text("\n".join(lines))
