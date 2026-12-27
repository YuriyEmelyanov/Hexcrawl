"""Render exact known-project coverage and the preserved Ulule retrieval cursor."""
from decimal import Decimal
import json
from pathlib import Path
import sys


def count(value):
    return f"{value:,}".replace(",", " ")


def pct(n, d, digits=5):
    factor = 10 ** digits
    whole, fractional = divmod(n * 100 * factor // d, factor)
    return f"{whole},{fractional:0{digits}d}%"


p = Path(sys.argv[1])
state = json.loads((p / "summary.json").read_text())
cursor = json.loads((p / "retrieval-summary.json").read_text())["queues"]
launch = state["hourly_launch_delta"]
throughput = state["project_throughput"]
numerator, denominator = (throughput[k] for k in ("reviewed_unique", "known_unique"))
delta = Decimal(launch["reviewed_added"] * 100) / Decimal(denominator)
lines = [
    "# Краудфандинг — продолжение до 70%", "",
    f"Разобрано **{count(numerator)} из {count(denominator)} известных уникальных запусков** "
    f"({pct(numerator, denominator)}). За запуск сохранено **{count(launch['reviewed_added'])}** решений. "
    f"Прирост составил {str(round(delta, 5)).replace('.', ',')} п.п.",
    "",
    f"До 70% осталось **{count(throughput['target_remaining'])}**. "
    f"Порог составляет {count((denominator * 7 + 9) // 10)} разобранных.",
    "",
    "| Площадка | Разобрано | Известно | Доля | Прирост за запуск |",
    "|---|---:|---:|---:|---:|",
]
for row in state["platform_coverage"]:
    platform, n, d = (row[k] for k in ("platform", "reviewed", "minimum_known"))
    lines.append(f"| {platform} | {count(n)} | {count(d)} | {pct(n, d, 2)} | "
                 f"+{count(launch['platform_delta'].get(platform, 0))} |")
other = state["other_eight"]
material = json.loads((p / "material-checks.json").read_text())
lines.extend([
    "",
    f"На восьми площадках вне Kickstarter разобрано {count(other['reviewed'])} из "
    f"{count(other['minimum_known'])} известных запусков "
    f"({pct(other['reviewed'], other['minimum_known'], 2)}).",
    "",
    f"На Ulule проверены ответы по {count(cursor['earlier']['attempted'])} карточкам из раннего списка и "
    f"{count(cursor['compact']['attempted'])} из {count(cursor['compact']['queue_length'])} карточек "
    "из основной очереди. Решения основаны на тексте автора и описании финансируемого результата. "
    "Ошибки запросов и отложенные случаи отражены в [курсоре](retrieval-summary.json).",
    "",
])
if material.get("confirmed_regional_hex_signals_added"):
    lines.extend([
        "Подтверждено **En Terres Sauvages**, выпущенное французское дополнение для Dungeon World. "
        "В нём есть совместное создание региональной карты с опциональной гекс-сеткой и таблицы наполнения. "
        "Ulule указывает 231 спонсора кампании и 428 заказов. "
        "Заказы сохранены отдельным полем. "
        "[Карточка и первоисточники](material-checks.json) · [Поля Ulule](en-terres-sauvages-funding.json)",
        "",
    ])
lines.extend([
    "Пересчёт v8 ожидает 70% охвата. [Контрольная точка](summary.json)",
    "",
    "Закрытые ячейки краудфандинга — 42,48% (65 из 153, +0). "
    "Исторический срез Reddit — 88,97% (726 из 816, +0).",
])
(p / "report.md").write_text("\n".join(lines)+"\n")
