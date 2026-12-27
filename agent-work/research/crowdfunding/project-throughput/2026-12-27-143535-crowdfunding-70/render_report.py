"""Render the research batch without rounding coverage upward."""
from decimal import Decimal
import json
from pathlib import Path
import sys


def whole(value):
    return f"{value:,}".replace(",", " ")


def percent(numerator, denominator, digits=5):
    scale = 10 ** digits
    value = 100 * scale * numerator // denominator
    integer, fraction = divmod(value, scale)
    return f"{integer},{fraction:0{digits}d}%"


directory = Path(sys.argv[1])
summary = json.loads((directory / "summary.json").read_text())
counts = summary["project_throughput"]
launch = summary["hourly_launch_delta"]
known, reviewed = (counts[k] for k in ("known_unique", "reviewed_unique"))
progress = Decimal(100 * launch["reviewed_added"]) / known
lines = [
    "# Краудфандинг — продолжение до 70%", "",
    f"Разобрано **{whole(reviewed)} из {whole(known)} известных уникальных запусков** "
    f"({percent(reviewed, known)}). За запуск сохранено **{whole(launch['reviewed_added'])}** решений. "
    f"Прирост составил {format(progress, '.5f').replace('.', ',')} п.п.",
    "",
    f"Для 70% требуется {whole((7 * known + 9) // 10)} разобранных. "
    f"Осталось **{whole(counts['target_remaining'])}**. Знаменатель сохранён по предыдущей проверке.",
    "",
    "| Площадка | Разобрано | Известно | Доля | Прирост |",
    "|---|---:|---:|---:|---:|",
]
for row in summary["platform_coverage"]:
    name, n, d = (row[k] for k in ("platform", "reviewed", "minimum_known"))
    lines.append(f"| {name} | {whole(n)} | {whole(d)} | {percent(n, d, 2)} | "
                 f"+{whole(launch['platform_delta'].get(name, 0))} |")
other = summary["other_eight"]
lines.extend([
    "",
    f"На восьми площадках вне Kickstarter разобрано {whole(other['reviewed'])} из "
    f"{whole(other['minimum_known'])} известных запусков "
    f"({percent(other['reviewed'], other['minimum_known'], 2)}).",
    "",
    "Проверка обнаружила кампанию Cinderedge с явным действием по созданию карты. "
    "Размер карты и геометрия сетки остаются открытыми. Сохранены также разборы "
    "The Dire Forest, Pyramid of the Lost King и The Gunslinger's Guide to Rexfald. "
    "Новых подтверждённых входов для четырёх рейтингов в этой партии нет. "
    "[Карточки проверки](material-checks.json)",
    "",
    f"В объединённой выгрузке Kickstarter осталось {whole(165114 - launch['platform_delta'].get('Kickstarter', 0))} "
    "строк. Следующий приоритет — дополнить их первичными текстами кампаний и лотов. "
    "Публичный архив Berkeley вернул HTTP 403 на запросы двух частей. "
    "Сверка 51 URL карты сайта Boomstarter совпала с прежним снимком. "
    "[Источники и покрытия](summary.json) · [Проверка доступа](source-probes.json)",
    "",
    "Закрытые ячейки краудфандинга — 42,48% (65 из 153, +0). "
    "Исторический срез Reddit — 88,97% (726 из 816, +0).",
])
(directory / "report.md").write_text("\n".join(lines) + "\n")
