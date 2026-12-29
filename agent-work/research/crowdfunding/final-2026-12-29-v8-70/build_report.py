"""Generate the owner report from the saved checkpoint and ranking output."""
from decimal import Decimal, ROUND_DOWN
import json
from pathlib import Path

root = Path(__file__).parent

def read(name):
    return json.loads((root / name).read_bytes())

def number(n):
    return f"{n:,}".replace(",", " ")

def pct(n, k, digits=5):
    return str((Decimal(n) * 100 / Decimal(k)).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_DOWN)).replace(".", ",")

def display(v):
    return "—" if v is None else format(v, ".7g").replace(".", ",")

def rel(path):
    return "../" + path.split("/crowdfunding/", 1)[1]

def table(lines, header, rows):
    lines.extend(["| " + " | ".join(header) + " |", "| " + " | ".join(["---"] * len(header)) + " |"])
    for row in rows:
        lines.append("| " + " | ".join(str(x).replace("|", "∣") for x in row) + " |")
    lines.append("")

evidence = read("evidence.json")
coverage = read("coverage.json")
ranked = read("rankings.json")
changes = read("movements.json")
verified = read("verification.json")
total = coverage["project_throughput"]
n, k = total["reviewed_unique"], total["known_unique"]
old_n, old_k = 501998, 771164
required = (7 * k + 9) // 10
progress = coverage["hourly_launch_delta"]
labels = {"create": "Создание карты", "develop": "Наполнение карты", "play_now": "Готовый гекскроул", "overall": "Общий"}
axes = tuple(labels)
by_key = {r["key"]: r for r in evidence["admitted"]}
beyond = [display(next(r["rank"] for r in value["play_now"] if r["id"]=="LITM_BTW"))
          for value in ranked["full"].values()]
lines = [
    "# Краудфандинг HexCrawl · 70% известных запусков и рейтинги v8",
    "",
    f"**Разобрано {number(n)} из {number(k)} известных запусков, {pct(n, k)}%.** Минимум для порога {number(required)}. "
    f"По сравнению с v7 добавлено {number(n-old_n)} разборов, подтверждённый знаменатель вырос на {number(k-old_k)}. "
    f"За последний запуск добавлено {number(progress['new_unique'])} вердиктов и {number(progress['new_known_unique'])} известных запусков.",
    "",
    f"Предложение **{evidence['proposal_id']}** ожидает согласования. [Пороговая контрольная точка]({rel(evidence['coverage_ref'])}). "
    f"[Исходная версия v7]({rel(evidence['baseline_ranking_ref']).replace('rankings.json','report.md')}).",
    "",
    "В базовой калибровке в топ-20 готовых гекскроулов входит Purple Planet. Pathfinder 2, Shadowdark и Forbidden Lands получили дополнительные подтверждённые свидетельства спроса. "
    "Наполнение Forbidden Lands усилилось. Порядок общего рейтинга и создания карты в базовой калибровке сохранился.",
    "",
    "## Топ-20 в четырёх сценариях",
    "",
]
result = ranked["top20"]["reference"]
table(lines, ["Место", *labels.values()], [[
    index+1,
    *[result[axis][index]["title"] + (f" ({display(result[axis][index]['rank'])})" if result[axis][index]["rank"] != index+1 else "")
      for axis in axes],
] for index in range(20)])
lines.extend([
    "Показаны позиции строк. При равном индексе в скобках указано среднее занятое место. "
    "Для общего рейтинга пересчитаны места в общей когорте по трём сценариям.",
    "",
    "## Изменения относительно v7",
    "",
])
meaningful = []
for ax in axes:
    for m in changes["reference"][ax]:
        if not (m["campaign_keys"] or m["entered_top20"] or m["left_top20"]):
            continue
        reasons = []
        for key in m["campaign_keys"]:
            item = by_key[key]
            amount = f"{number(item['n'])} из {number(item['gross'])}" if item["n"] != item["gross"] else number(item["gross"])
            reasons.append(f"[{item['title']}]({item['sources'][0]}) ({amount})")
        reason = " · ".join(reasons) or "Относительное смещение после входа Purple Planet."
        meaningful.append([labels[ax], m["title"], f"{display(m['before'])} → {display(m['after'])}",
                           f"{display(m['score_before'])} → {display(m['score_after'])}", reason])
table(lines, ["Сценарий", "Игра или формат", "Место v7 → v8", "U v7 → v8", "Кампания и число"], meaningful)
lines += [
    "В консервативной калибровке Forbidden Lands поднимается с 11-го на 6-е место по наполнению, с 9-го на 7-е по готовой игре и с 14-го на делимое 11,5-е место в общем рейтинге. "
    "В оптимистичной Purple Planet поднимается с 21-го на 16-е место по готовой игре. "
    f"Beyond the Woods ★ занимает {' / '.join(beyond)} места по готовому гекскроулу в консервативной, базовой и оптимистичной калибровках соответственно. Его индекс сохраняется. "
    "Это лицензированное дополнение Legend in the Mist, спрос на базовую кампанию к нему не приписан.",
    "",
    "## Границы числового учёта",
    "",
    f"В пересчёт вошло {verified['admitted_unique_campaigns']} отдельных подтверждённых стартов. У нескольких запусков пригодность подтверждена для двух сценариев. "
    "Такой запуск имеет одну запись доказательства и применяется к каждому подтверждённому сценарию отдельно. Общий рейтинг усредняет места.",
    "",
    "Валы кампаний измеряют спонсорства. Для совместных пакетов Dark Forest, Shadowdark VF и Sapiens применены прежние коэффициенты q = 0,25 / 0,5 / 1 по вариантам калибровки. "
    "q отражает состав совместного предложения. Число получателей отдельных продуктов и пересечение спонсоров разных запусков не оценивались. Для The Bitter Reach использован подтверждённый минимум уровней с книгой, без дополнительного умножения на q.",
    "",
    "Würm 2e даёт подтверждённые процедуры создания и наполнения карты в базовой книге. В материалах Sapiens подтверждены и эти процедуры, и выпущенные готовые регионы. "
    "Создание и наполнение для новых самостоятельных игр ещё не получили сопоставимой калибровки v7. Эти свидетельства сохранены. Sapiens участвует в готовом сценарии.",
    "",
    "Dragonbane: Die Grüne Ebene, немецкие дополнения Forbidden Lands и французский Purple Planet дают подтверждённые карты и процедуры готовой игры. "
    "Toujours plus loin для Beyond the Wall подтверждает совместное создание и наполнение региональной карты. У этих страниц общий счётчик нескольких предложений и фаз. Их валовые счётчики записаны в доказательствах без прибавки в основной расчёт. "
    "Сопоставление также удерживает повторно обнаруженные кампании Junkyard at the Edge и обе Witch-Lords of Skull Mountain на ранее учтённых идентификаторах.",
    "",
    "[Все подтверждённые и отложенные случаи, источники и ID](evidence.json).",
    "",
    "## Покрытие по площадкам",
    "",
]
table(lines, ["Площадка", "Разобрано", "Известно", "Доля известных", "Остаток", "Источник знаменателя"], [
    [r["platform"], number(r["reviewed"]), number(r["minimum_known"]), pct(r["reviewed"], r["minimum_known"])+"%",
     number(r["minimum_known"]-r["reviewed"]), f"[Данные]({rel(r['source'])})"] for r in coverage["platform_coverage"]
])
others = coverage["other_eight"]
strict = coverage["strict_cells"]
lines += [
    f"Суммарно по восьми площадкам вне Kickstarter {number(others['reviewed'])} / {number(others['minimum_known'])} известных запусков, {pct(others['reviewed'], others['minimum_known'])}%. "
    f"Справочный показатель полностью закрытых ячеек {strict['closed']} из {strict['total']}, {pct(strict['closed'], strict['total'], 2)}%. Прирост полностью закрытых ячеек в этом запуске 0.",
    "",
    "Охват включает все исходы на девяти площадках. Сохранён временной срез с 1 января 2010 года до 4 декабря 2026 года, верхняя дата исключена. Полная совокупность запусков неизвестна.",
    "",
    "## Воспроизведение",
    "",
    "Из этой папки запустить python recompute.py и затем python build_report.py. Расчёт читает закреплённые рейтинги v7 и калибровки v6-gross. "
    "При пустом списке новых доказательств контроль воспроизводит базовые места и индексы v7 во всех сценариях.",
    "",
    "[Четыре рейтинга и три калибровки](rankings.json) · [Все изменения CSV](movements.csv) · [Проверки](verification.json) · [Снимок охвата](coverage.json).",
    "",
]
(root / "report.md").write_text("\n".join(lines))
