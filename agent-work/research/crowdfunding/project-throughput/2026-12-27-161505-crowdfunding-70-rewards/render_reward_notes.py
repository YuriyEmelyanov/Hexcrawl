"""Render the final stage with links to the two earlier immutable reports."""
import json
from pathlib import Path
import sys

out=Path(sys.argv[1])
previous=Path(sys.argv[2]).parent.name
source=json.loads((out/"summary.json").read_text())
cursor=json.loads((out/"reward-cursor.json").read_text())
status=cursor["status_counts"]
def num(n): return f"{n:,}".replace(",","\u202f")
count=source["new_decisions_by_platform"].get("Kickstarter",0)
alias_count=status.get("verified_public_route_alias",0)
legacy_count=status.get("legacy_reward_markup_restored",0)
valid=status.get("original_identity_verified",0)
later=f"Последняя партия Kickstarter дала **{num(count)}** решений. Из {num(cursor['requested'])} архивных запросов нативный ID и точное время запуска подтверждены у {num(valid)}. Страницы со старой разметкой восстановили описания наград для {num(legacy_count)} кампаний. Проверено {num(alias_count)} исторических смен адреса по одному и тому же ID. [Курсор и проверка источников](reward-cursor.json)."
lines=[
    later,
    f"Всего за запуск +{num(source['hourly_launch_delta']['platform_delta'].get('Ulule',0))} на Ulule и +{num(source['hourly_launch_delta']['platform_delta'].get('Kickstarter',0))} на Kickstarter. [Отчёт Ulule](../2026-12-27-153712-crowdfunding-70/report.md) · [Предыдущая партия Kickstarter](../{previous}/report.md).",
    f"У **Creature & Encounter RPG Card Decks** подтверждён выпуск и применение колод для наполнения гексов. 237 валовых спонсорств относятся ко всей кампании. Архив двух наград подтверждает минимум 77 спонсорств с включёнными колодами встреч. [Доказательства](../{previous}/material-checks.json) · [Проверка уровней наград](../{previous}/inkwell-reward-proof.json).",
    "Следующий источник — открытые архивные карточки с полными текстами и наградами. Результаты контрольной выборки и пробелы источников сохранены. [Продолжение](next-source-options.json).",
]
(out/"story-report.txt").write_text("\n\n".join(lines)+"\n")
