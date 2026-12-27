"""Render the verified coverage checkpoint as a short Russian owner report."""
from decimal import Decimal, ROUND_DOWN
import json
from pathlib import Path
import sys

folder=Path(sys.argv[1])
pack=json.loads((folder/"summary.json").read_text(encoding="utf-8"))
pt=pack["project_throughput"]
launch=pack["hourly_launch_delta"]
bench=json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))["project_throughput"]

def count(n):
    return f"{n:,}".replace(",","\u202f")

def percent(a,b,places="0.00000"):
    value=(Decimal(a)*100/Decimal(b)).quantize(Decimal(places),rounding=ROUND_DOWN)
    return str(value).replace(".",",")+"%"

reviewed=pt["reviewed_unique"]
known=pt["known_unique"]
remaining=pt["target_remaining"]
delta=launch["platform_delta"]
start=Decimal(bench["reviewed_unique"])*100/Decimal(bench["known_unique"])
now=Decimal(reviewed)*100/Decimal(known)
increment=(now-start).quantize(Decimal("0.00001"),rounding=ROUND_DOWN)
lines=[
    "# Краудфандинг HexCrawl · контрольная точка спринта до 70%",
    "",
    f"Разобрано **{count(reviewed)} из {count(known)} известных уникальных запусков**, или **{percent(reviewed,known)}**.",
    f"От v7 прибавилось **{count(launch['reviewed_added'])} разборов** и {count(known-bench['known_unique'])} запусков в знаменателе. Изменение охвата составило +{str(increment).replace('.',',')} п. п.",
    f"Порог составляет {count(reviewed+remaining)} разборов. Осталось **{count(remaining)}**. Пересчёт v8 ожидает достижения порога.",
    "",
    "| Площадка | Разобрано | Известно | Доля известных | Новых разборов |",
    "|---|---:|---:|---:|---:|",
]
for row in pack["platform_coverage"]:
    name=row["platform"]
    a,b=row["reviewed"],row["minimum_known"]
    lines.append(f"| {name} | {count(a)} | {count(b)} | {percent(a,b,'0.01')} | +{count(delta.get(name,0))} |")
other=pack["other_eight"]
lines.extend([
    "",
    f"Восемь площадок вне Kickstarter в сумме дают {count(other['reviewed'])} разборов из {count(other['minimum_known'])} известных запусков ({percent(other['reviewed'],other['minimum_known'],'0.01')}).",
    "",
    "В восстановленных выгрузках Kickstarter подтвердились 2 539 дополнительных запусков. В BackerKit подтверждены 110 дополнительных нативных кампаний Holiday Market. Общая цифра мероприятия отдельно не прибавлялась. [Kickstarter](../2026-12-27-115105-crowdfunding-70/population-update.json) · [BackerKit](../2026-12-27-120030-crowdfunding-70/population-update.json)",
    "",
    "- Cinderwake для Shadowdark подтверждён как выпущенное региональное приключение с 94 спонсорствами отдельной кампании. [Карточка](../2026-12-27-115105-crowdfunding-70/material-checks.json)",
    "- Renegade Realms подтверждён как набор региональных гекс-модулей с описанными местами. У трёх отдельных кампаний 310, 284 и 288 спонсорств. Привязка этих чисел к отдельным системам отсутствует. [Карточки и источники](material-checks.json)",
    "- BackerKit подтвердил наличие готовых гекскроулов и средств создания карт в четырёх праздничных ассортиментах. Распределение валовых спонсорств по продуктам не раскрыто. [Карточки](../2026-12-27-120030-crowdfunding-70/material-checks.json)",
    "",
    "Следующий проход переиспользует сохранённые архивы Kickstarter и короткие карточки Ulule. Восстановленные ранние и средние архивы Kickstarter дали 38 344 строки с подтверждённым запуском и текстом, Riley дал 5 608. Это объём входа до проверки на повторы и пригодность, поэтому он не входит в числитель автоматически. Для продолжения используются воспроизводимые индексы и сохранённые решения. [Контрольная точка](summary.json) · [Сверка разборов](verified-launch.json)",
    "",
    "Reddit — 88,97% (закрыто 726 из 816, +0, исторический срез).",
    "",
    "Краудфандинг по полностью закрытым ячейкам — 42,48% (65 из 153, +0).",
    ""
])
(folder/"report.md").write_text("\n".join(lines),encoding="utf-8")
