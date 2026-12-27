"""Render the owner report from the verified crowdfunding checkpoint."""
import json
from pathlib import Path
import sys
from decimal import Decimal, ROUND_DOWN

directory=Path(sys.argv[1])
summary=json.loads((directory/"summary.json").read_text())
counts=summary["project_throughput"]
launch=summary["hourly_launch_delta"]
audit=json.loads((directory/"verified-launch.json").read_text())
plan=json.loads((directory/"continuation.json").read_text())

def whole(value):
    return f"{value:,}".replace(",","\u202f")

def pct(n,d,precision=5):
    q=Decimal(1).scaleb(-precision)
    return (Decimal(100)*Decimal(n)/Decimal(d)).quantize(q,rounding=ROUND_DOWN)

known,reviewed=counts["known_unique"],counts["reviewed_unique"]
opening_known=plan["known_at_launch_start"]
opening_reviewed=launch["reviewed_before"]
ratio=pct(reviewed,known)
delta=(Decimal(100)*reviewed/known-Decimal(100)*opening_reviewed/opening_known)
required=audit["minimum_required"]
lines=[
    "# Краудфандинг — продолжение до 70%",
    "",
    f"Разобрано **{whole(reviewed)} из {whole(known)} известных уникальных запусков**, или **{ratio}%**. За запуск сохранено **{whole(launch['reviewed_added'])}** решений. Прирост доли составил **{delta:.5f} п.п.**",
    "",
    f"Для 70% требуется {whole(required)} разобранных. Осталось **{whole(counts['target_remaining'])}**.",
    "",
    f"В знаменатель добавлено **{whole(known-opening_known)}** запусков Ulule. Площадки, даты и основания учёта приведены в [проверке новых ID](../2026-12-27-130414-crowdfunding-70/population-update.json).",
    "",
    "| Площадка | Разобрано | Известно | Доля | Прирост разборов |",
    "|---|---:|---:|---:|---:|",
]
for row in summary["platform_coverage"]:
    name=row["platform"]
    reviewed,known=row["reviewed"],row["minimum_known"]
    lines.append(f"| {name} | {whole(reviewed)} | {whole(known)} | {pct(reviewed,known,2)}% | +{whole(launch['platform_delta'].get(name,0))} |")
other=summary["other_eight"]
lines.extend([
    "",
    f"На восьми площадках вне Kickstarter разобрано {whole(other['reviewed'])} из {whole(other['minimum_known'])} известных запусков, или {pct(other['reviewed'],other['minimum_known'],2)}%.",
    "",
    "## Подтверждённые свидетельства для v8",
    "",
    "| Кампания | Валовые спонсорства | Что подтверждено |",
    "|---|---:|---|",
    "| Wicked Worlds | 341 | Выпущенное дополнение Mothership содержит готовые гексовые сценарии, пустые гекскарты и таблицы для создания и наполнения. |",
    "| Northern Marches | 815 | Выпущенное дополнение содержит нумерованные региональные гекскарты, ключ, встречи и правила путешествия. Число взято из итоговой карточки Kickstarter. |",
    "| Citadel of the Sun Kings | 616 | Подтверждён гекскроул Red Wastes для OSE. Издатель сообщил о черновом PDF и передаче финальных файлов в печать. |",
    "| Realm Fables: Overland | 216 | Сверены сохранённые свидетельства о системно-нейтральном атласе и инструментах наполнения. |",
    "",
    "[Wicked Worlds, Northern Marches и Realm Fables](../2026-12-27-125151-crowdfunding-70/material-checks.json) · [Citadel и открытые случаи](material-checks.json)",
    "",
    "## Продолжение",
    "",
    f"Из {whole(plan['ulule_archive_queue_size'])} карточек очереди Ulule запрошено {whole(plan['ulule_archive_requests_completed'])}. Осталось запросить {whole(plan['ulule_archive_queue_size']-plan['ulule_archive_requests_completed'])} карточек и повторить запросы по временным сбоям.",
    f"В объединённой выгрузке Kickstarter остаётся {whole(170969-launch['platform_delta'].get('Kickstarter',0))} строк с названиями и аннотациями для разбора либо проверки отложенных случаев.",
    "",
    "Пороговый статус, проверка дублей и ссылки на партии доступны в [контрольной точке](summary.json). Пересчёт v8 ожидает достижения 70%.",
    "",
    "Закрытые ячейки краудфандинга — 42,48% (65 из 153, +0 за запуск). Исторический срез Reddit — 88,97% (726 из 816, +0).",
])
(directory/"report.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
