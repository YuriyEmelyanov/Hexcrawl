"""Write the original campaign archive stage findings into the launch report."""
import json
from pathlib import Path
import sys

out=Path(sys.argv[1])
cur=json.loads((out/"warc-cursor.json").read_text())
s=json.loads((out/"summary.json").read_text())
material=json.loads((out/"material-checks.json").read_text())
def number(n): return f"{n:,}".replace(",","\u202f")
requested=cur["requested"]
valid=cur["source_statuses"].get("original_identity_verified",0)
count=s["new_decisions_by_platform"].get("Kickstarter",0)
texts=[
    f"Kickstarter. Из {number(requested)} запрошенных архивных страниц {number(valid)} подтвердили исходный нативный ID, маршрут и год запуска. В числитель вошло {number(count)} новых решений. [Курсор и причины по остальным карточкам](warc-cursor.json).",
    f"На Ulule сохранено +{number(s['hourly_launch_delta']['platform_delta'].get('Ulule',0))} решений за этот запуск. [Отчёт Ulule](../{s['previous_checkpoint_ref'].split('/')[-2]}/report.md).",
]
if material["confirmed_regional_hex_signals_added"]:
    texts.append("Inkwell Ideas выпустила **Creature & Encounter RPG Card Decks**. Колоды встреч предназначены для наполнения гексов. Kickstarter подтверждает **237 спонсорств кампании**. Архив наград подтверждает **минимум 77** на двух уровнях, где эти колоды гарантированно входили в состав. Остальные варианты выбирали наборы самостоятельно либо могли добавить колоды к другой награде. [Свидетельства](material-checks.json) · [Состав уровней](inkwell-reward-proof.json).")
texts.append("Региональный и мировой картографические примеры рассмотрены отдельно от локальных сеток и обычных сюжетных материалов. [Решения и открытые вопросы](material-checks.json).")
(out/"story-report.txt").write_text("\n\n".join(texts)+"\n")
