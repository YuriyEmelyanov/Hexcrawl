"""Render reproducible Russian rankings, movement tables and nine-platform coverage."""
from decimal import Decimal
import json
from pathlib import Path
import sys

folder, scope = map(Path, sys.argv[1:])
read=lambda path:json.loads(path.read_text())
result=read(folder/"rankings.json")
evidence=read(folder/"evidence.json")
moves=read(folder/"movements.json")
summary=read(scope)
p=summary["project_throughput"]
display={"create":"Создание карты","develop":"Наполнение карты","play_now":"Готовый гекскроул","overall":"Общий"}
def integer(x): return f"{x:,}".replace(","," ")
def pct(a,b):
    return str(Decimal(10000000*a//b)/100000).replace(".",",")+"%"
def n(x):
    return "—" if x is None else f"{x:g}".replace(".",",")
lines=[
    "# Краудфандинг HexCrawl · итог спринта 65% и рейтинги v7",
    "",
    "**Предложение HX-RSR-CF-HEX-RANK-20261227-v7-65. Статус — ожидает согласования числовых изменений.**",
    "",
    f"Разобрано **{integer(p['reviewed_unique'])} из {integer(p['known_unique'])} известных запусков**, или **{pct(p['reviewed_unique'],p['known_unique'])}**. Порог — {integer((13*p['known_unique']+19)//20)}. От исходного v6 прибавилось {integer(p['reviewed_unique']-461209)} разборов. В последней партии 2 420 новых решений Kickstarter и 938 Ulule, дублей по итоговой сверке 0.",
    "",
    "Охват — девять согласованных площадок × 2010–2026. Счётчик известных запусков включает подтверждённые минимумы и нижние границы. Полная совокупность запусков остаётся неизвестной. Прежняя справочная матрица полностью закрытых ячеек — 65 из 153.",
    "",
    f"[Контрольная точка охвата](../{evidence['coverage_ref'].split('crowdfunding/',1)[-1]})",
    "",
    "## Четыре рейтинга · базовая калибровка",
    "",
    "| Место | Создание карты | Наполнение карты | Готовый гекскроул | Общий |",
    "|---:|---|---|---|---|",
]
ref=result["top20"]["reference"]
for i in range(20):
    titles=[r[i]["title"]+(f" (место {n(r[i]['rank'])})" if r[i]["rank"]!=i+1 else "") for r in ref.values()]
    lines.append(f"| {i+1} | "+" | ".join(t.replace("|"," / ") for t in titles)+" |")
lines += ["","★ Beyond the Woods — отдельный лицензированный формат для Legend in the Mist. В референсе готовый гекскроул №"+n(next(r["rank"] for r in result["full"]["reference"]["play_now"] if r["id"]=="LITM_BTW"))+". Числа базовой кампании Legend in the Mist к нему не прибавлялись. В отдельной строке подтверждается пригодность дополнения, а пригодность базовых правил оценивается по собственным источникам.","",
          "## Что изменилось относительно v6","",
          "В сценариях изменения показаны в единицах U, то есть в модельной полезности. В общем рейтинге показано среднее место внутри общей когорты по трём сценариям. Одинаковые показатели делят среднее место.",
          "",
          "| Сценарий | Игра или формат | Место v6 → v7 | Показатель v6 → v7 | Основание |","|---|---|---:|---:|---|"]
why={"MAUS":"Два готовых гекскроула, 1 191 валовое спонсорство. Для наполнения отдельные 438 спонсорств Hog Waller.",
     "SD":"The Tower of Rime Light · 208 спонсорств готового гекскроула.",
     "OSE":"Troll Hunter · 199 спонсорств выпущенного регионального дополнения."}
formats={x["id"]:x for x in evidence["ready_formats"]}
for axis,rows in moves["reference"].items():
    for row in rows:
        g=row["id"]
        reason=why.get(g,"")
        if g in formats: reason=f"Выпущенный отдельный формат · {formats[g]['n']} валовых спонсорств."
        if row["before"] is None and not reason: reason="Выпущенное дополнение с подтверждённой механикой, числовой вклад рассчитан по v6-gross."
        if not reason: reason="Сдвиг после включения подтверждённых сигналов и пересчёта относительных мест."
        lines.append(f"| {display[axis]} | {row['title'].replace('|',' / ')} | {n(row['before'])} → {n(row['after'])} | {n(row['score_before'])} → {n(row['score_after'])} | {reason} |")
lines += ["", "Создание карты сохраняет порядок v6. У Mausritter позиции в базовой калибровке таковы: создание 12 → 12, наполнение 25 → 22, готовый 26 → 19, общий 21 → 17. Только подтверждённая владельцем правка двух готовых кампаний дала ранее общий результат 18,5. Место 17 включает отдельное предложение HG66-MAUS-DEVELOP-0.1.", "",
          "## Подтверждённые находки","",
          "| Проект | Валовые спонсорства | Что подтверждено |","|---|---:|---|",
          "| [Troll Hunter](https://crumblingkeep.itch.io/troll-hunter) | 199 | Выпущенный болотный гекскроул для OSE. Ключи мест и таблицы троллей. |",
          "| [Tower of the Devil Born Magister](https://crumblingkeep.itch.io/tower-of-the-devil-born-magister) | 167 | Выпущенный региональный сценарий MÖRK BORG, восстановлен сопоставимый отдельный формат. |",
          "| [The Fantasy Grind](https://crumblingkeep.itch.io/the-fantasy-grind) | 105 | Изданный гекскроул по четырём областям. Один исходный запуск OSE/5e. Генераторы поселений, встреч, слухов и погоды относятся к наполнению. |",
          "| [The Amethyst Alcove](https://www.kickstarter.com/projects/portaljester/the-amethyst-alcove) | 369 | Готовый региональный гекскроул по тундре, выпущен с картой A3. |",
          "| [The Wanting Wizard](https://ettingames.com/products/dcc-rpg-the-wanting-wizard) | 149 | Выпущенный гекскроул для DCC. Дополнительные продажи в других кампаниях исключены из числа. |",
          "| [Ends of the Earth](https://potatocubed.itch.io/ends-of-the-earth) | 174 | Выпущенный системно-нейтральный гекскроул с наземной и подземной картами. |",
          "| [12 Years](https://www.maxmoongames.com/) | 237 | Выпущенная базовая игра со своим Hexploring. Требуется калибровка операции построения карты в ходе игры. Повторного учёта спонсорств нет. |",
          "", "Rinn и Desecrated остаются с подтверждённым сигналом кампании при открытом вопросе выпуска. Для Junk City не подтверждён региональный гекскроул. Chimneyhaus — 37 видимых покупок перка, число других получателей неизвестно. В счёт 438 за Hog Waller покупки перка не добавлялись.",
          "",
          "## Покрытие по площадкам","",
          "| Площадка | Разобрано | Известно | Доля |","|---|---:|---:|---:|"]
for row in summary["platform_coverage"]:
    a,b=row["reviewed"],row["minimum_known"]
    lines.append(f"| {row['platform']} | {integer(a)} | {integer(b)} | {pct(a,b)} |")
outside=summary["other_eight"]
lines += ["",
          f"Восемь площадок вне Kickstarter суммарно дают {integer(outside['reviewed'])} разборов из {integer(outside['minimum_known'])} известных запусков, или {pct(outside['reviewed'],outside['minimum_known'])}. Доли 100% относятся к известным запускам соответствующей площадки.",
          "",
          "## Воспроизведение",
          "",
          "Из папки результата запустить `python recompute.py .. .`. Скрипт вызывает замороженный v6-gross и применяет прежние калибровки K, G, w, q и сценарные формулы. Нативный запуск и проверенные алиасы учитываются один раз. Валовые спонсорства разных запусков не пересчитываются в уникальных людей. Независимые выпуски с подтверждённой готовой региональной картой получают сравнимую калибровку формата. Подтверждённые дополнения к уже ранжированному ядру могут давать спрос на конкретный сценарий при отдельной фиксации происхождения сигнала. В общий рейтинг входят игры из общей когорты по трём сценариям.",
          "",
          "[Все места, коэффициенты и три калибровки](rankings.json) · [Движения CSV](movements.csv) · [Источники и решения](evidence.json) · [Исходная поправка Mausritter](../final-2026-12-26-v6-gross/report.md)."]
(folder/"report.md").write_text("\n".join(lines)+"\n")
