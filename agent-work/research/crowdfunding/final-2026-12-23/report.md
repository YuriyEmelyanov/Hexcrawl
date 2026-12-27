# Итог краудфандингового спринта и рейтинг НРИ для HexCrawl

**23 декабря 2026 года. Разобрано 426 382 из 768 527 известных уникальных запусков (55,48%).** Порог 50% достигнут по утверждённому показателю. Полное число запусков неизвестно. В согласованном охвате девять площадок с 1 января 2010 года по 3 декабря 2026 года включительно, по UTC и со всеми исходами. В известном корпусе осталось 342 145 записей. Архивная матрица отдельно даёт 42,48% (65 из 153 закрытых ячеек).

[Итоговый числитель](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-23-042424-crowdfunding-stocked-archives/summary.json) · [Доказательства известного знаменателя](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-191704-crowdfunding-archive-replay/population-minimum-and-ulule-archive-union.json) · [Предыдущая утверждённая версия рейтинга](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/market/three-scenario-ranking-2026-11-15.json)

## Охват по площадкам

| Площадка | Разобрано | Известно | Доля известных | Остаток | Источник масштаба |
|---|---:|---:|---:|---:|---|
| Kickstarter | 404 467 | 694 738 | 58,22% | 290 271 | [сверка](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-20-172507-launch-summary.json) |
| BackerKit | 289 | 534 | 54,12% | 245 | [сверка](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-092442-crowdfunding-source-recovery/population-minimum.json) |
| Gamefound | 511 | 929 | 55,01% | 418 | [сверка](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-092442-crowdfunding-source-recovery/population-minimum.json) |
| Crowdfundr | 7 | 7 | 100,00% | 0 | [сверка](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-092442-crowdfunding-source-recovery/crowdfundr-recovered-campaign-identity-and-regional-hex-manifest.json) |
| Game On Tabletop | 40 | 203 | 19,70% | 163 | [сверка](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-161543-gameontabletop-2019-commoncrawl.json) |
| CrowdRepublic | 513 | 513 | 100,00% | 0 | [сверка](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-072443-crowdfunding-independent-text/summary.json) |
| Ulule | 18 432 | 58 411 | 31,56% | 39 979 | [сверка](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-191704-crowdfunding-archive-replay/population-minimum-and-ulule-archive-union.json) |
| Planeta.ru | 2 023 | 10 500 | 19,27% | 8 477 | [сверка](https://tramplin.media/news/5/9085) |
| Boomstarter | 100 | 2 692 | 3,71% | 2 592 | [сверка](https://1economic.ru/lib/122080) |

Состав известных проектов различается по площадкам. В том числе некоторые исторические источники удостоверяют лишь состоявшиеся сборы или подтверждённые оригинальные запуски. 100% на двух площадках относится к указанным известным наборам. Каталог игр и индекс правил сверены по версии GitHub. Живая витрина games.hexcrawl.ru при прямой проверке была недоступна.

## Что изменилось

В действующий рейтинг добавлены подтверждённые свидетельства краудфандинга с привязкой к сценариям и системам. **Все 71 числовое место воспроизведено, изменение каждого равно нулю.** Ни одно новое свидетельство не даёт сопоставимой оценки потенциальных ведущих или доли сценария. 31 отдельных игр и игровых форматов вынесены в раздел без числовых мест с указанием степени подтверждения, включая Oltréé! с неустановленным запуском. 4 записей показывают подтверждение на уровне дополнения. Свидетельства по 26 строкам прежней модели приведены в машиночитаемой сверке.

Правила модели v1.4-CROWS-addition. Для каждого сценария спрос D = M × p × T, применимость U = D × R × C. M — потенциальные ведущие за 12 месяцев, p — доля сценария, T — охват, R и C — коэффициенты модели. Общее место рассчитывается по среднему из трёх рангов U среди игр с полными входами, с усреднением занятых мест при равенстве. В отдельном сценарии создания участвуют также три строки с неполным общим расчётом. Низкий, опорный и высокий варианты проверены по исходным оценкам. Спонсоры, выручка, продажи, распространение и активные ведущие фиксируются своими единицами. Данные разных выпусков, языков и поздних продаж не складываются в уникальных людей.

## Приоритеты поддержки

- **Shadowdark и Old-School Essentials.** В первую очередь проверять подготовку и запуск готового региона. Импорт карты связывает ключ гекса с POI, ведущий скрывает сведения и раскрывает их при переходе. Для OSE также проверять размещение логова и заполнение гекса таблицей. [источник 1](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/kickstarter-2025-support-comparison-2026-12-03.json) · [источник 2](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/proposals/2026-12-03-crowdfunding-support-priority.md)
- **D&D 5e и Pathfinder.** Использовать The Demonplague и Kingmaker как контрольные случаи готового региона и переносимости ключей между поддерживаемыми играми. Сравнение с SD/OSE опирается на один класс источника — региональные дополнения. [источник 1](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/proposals/2026-12-03-crowdfunding-support-priority.md) · [источник 2](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-05-093333-gameontabletop-2019.json)
- **Crows, Mythic Bastionland, Dolmenwood и Land of Eem.** Верифицировать общее ведение маршрута, состояние раскрытия, ключи гексов и привязанные встречи. В Land of Eem дневной маршрут по обычному рельефу и сложной местности даёт проверяемое различие. [источник 1](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md) · [источник 2](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md) · [источник 3](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md)
- **Fourthmarches, Down We Go, Advanced Labyrinth Lord и Fornsaga.** Использовать различные масштабы, расход времени, рельеф и раскрытие местности для проверки общих операций L1/L2. Для отдельного режима нужна сопоставимая оценка спроса. 
- **DCC и MÖRK BORG.** Использовать готовый гекс, регистрацию встречи и добавление содержания как проверочные случаи совместимых дополнений. [источник 1](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-081952-crowdfunding-independent-sources/summary.json) · [источник 2](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-20-192037-kickstarter-story-throughput-summary.json)

## Полный числовой рейтинг

Места в правой колонке — в порядке «создание / наполнение / готовая игра» из опорного сценария. Место создания включает три дополнительные строки.

| Игра | Было | Стало | Δ | Сценарии | Основание |
|---|---:|---:|---:|---|---|
| D&D 5e | 1 | 1 | 0 | 1 / 1 / 1 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/proposals/2026-12-03-crowdfunding-support-priority.md) |
| Pathfinder 2 | 2 | 2 | 0 | 2 / 2 / 2 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-05-093333-gameontabletop-2019.json) |
| Knave 2e | 3 | 3 | 0 | 3 / 7 / 8 | Утверждённая база |
| Crows: Fortune or Death | 4,5 | 4,5 | 0 | 11 / 5 / 5 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md) |
| Shadowdark | 4,5 | 4,5 | 0 | 4 / 8 / 9 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/kickstarter-2025-support-comparison-2026-12-03.json) |
| Root: The Roleplaying Game | 6 | 6 | 0 | 7 / 10 / 13 | Утверждённая база |
| Cairn 2e | 7 | 7 | 0 | 9 / 14 / 10 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md) |
| Old-School Essentials | 8 | 8 | 0 | 8 / 12 / 14 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/proposals/2026-12-03-crowdfunding-support-priority.md) |
| Mythic Bastionland | 9 | 9 | 0 | 5 / 15 / 16 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md) |
| Dolmenwood | 10 | 10 | 0 | 30 / 4 / 4 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md) |
| Mothership | 11 | 11 | 0 | 25 / 9 / 7 | Утверждённая база |
| Worlds Without Number | 12 | 12 | 0 | 6 / 17 / 18 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-051422-kickstarter-resume-kickstarter-publisher-rpg-verification/verdicts.json) |
| Pathfinder 1 | 13 | 13 | 0 | 16 / 16 / 15 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-222016-crowdfunding-campaign-archive/summary.json) |
| Pirate Borg | 14 | 14 | 0 | 10 / 18 / 19 | Утверждённая база |
| Ashes Without Number | 15 | 15 | 0 | 13 / 19 / 21 | Утверждённая база |
| Vaults of Vaarn | 16 | 16 | 0 | 14 / 21 / 23 | Утверждённая база |
| Ironsworn: Starforged | 17 | 17 | 0 | 22 / 20 / 17 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding-hexcrawl-2026-12-03.md) |
| Black Sword Hack Ultimate Chaos | 18 | 18 | 0 | 15 / 23 / 25 | Утверждённая база |
| Into the Odd | 19 | 19 | 0 | 23 / 22 / 20 | Утверждённая база |
| Forbidden Lands | 20 | 20 | 0 | 46 / 13 / 11 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/kickstarter-2021-113419.json) |
| Swords & Wizardry Complete | 21 | 21 | 0 | 17 / 26 / 28 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-062011-crowdfunding-carryforward-summary.json) |
| The One Ring 2e | 22,5 | 22,5 | 0 | 71 / 3 / 3 | Утверждённая база |
| Torchbearer | 22,5 | 22,5 | 0 | 26 / 25 / 24 | Утверждённая база |
| Daggerheart | 24 | 24 | 0 | 27 / 27 / 26 | Утверждённая база |
| Salvage Union | 25,5 | 25,5 | 0 | 19 / 30 / 32 | Утверждённая база |
| Twilight: 2000 | 25,5 | 25,5 | 0 | 71 / 6 / 6 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-222016-crowdfunding-campaign-archive/summary.json) |
| Dungeon Crawl Classics | 27 | 27 | 0 | 20 / 31 / 36 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-081952-crowdfunding-independent-sources/summary.json) |
| OSRIC | 28 | 28 | 0 | 21 / 32 / 37 | Утверждённая база |
| Numenera | 29 | 29 | 0 | 71 / 11 / 12 | Утверждённая база |
| The Wildsea | 30 | 30 | 0 | 31 / 33 / 31 | Утверждённая база |
| ACKS II / Judges Journal | 31 | 31 | 0 | 24 / 35 / 38 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/kickstarter-2011-123441.json) |
| Death in Space | 32 | 32 | 0 | 32 / 36 / 30 | Утверждённая база |
| Mausritter | 33 | 33 | 0 | 18 / 40 / 41 | Утверждённая база |
| Stars Without Number Revised | 34 | 34 | 0 | 33 / 37 / 33 | Утверждённая база |
| Godbound | 35 | 35 | 0 | 28 / 41 / 42 | Утверждённая база |
| Ryuutama | 36 | 36 | 0 | 35 / 39 / 39 | Утверждённая база |
| Cloud Empress | 37 | 37 | 0 | 71 / 24 / 22 | Утверждённая база |
| The Black Hack 2e | 38 | 38 | 0 | 29 / 42 / 45 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-222016-crowdfunding-campaign-archive/summary.json) |
| LANCER | 39 | 39 | 0 | 48 / 38 / 34 | Утверждённая база |
| Dragonbane | 40 | 40 | 0 | 55 / 34 / 35 | Утверждённая база |
| Electric Bastionland | 41,5 | 41,5 | 0 | 36 / 44 / 44 | Утверждённая база |
| Savage Worlds AE | 41,5 | 41,5 | 0 | 42 / 43 / 40 | Утверждённая база |
| Ultraviolet Grasslands and the Black City | 43 | 43 | 0 | 71 / 29 / 27 | Утверждённая база |
| HYPERBOREA 3e | 44 | 44 | 0 | 71 / 28 / 29 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-222016-crowdfunding-campaign-archive/summary.json) |
| The Dark Eye 5 | 45 | 45 | 0 | 37 / 45 / 46 | Утверждённая база |
| Tormenta20 | 46 | 46 | 0 | 38 / 46 / 47 | Утверждённая база |
| Cosmere RPG | 47 | 47 | 0 | 40 / 47 / 48 | Утверждённая база |
| Scarlet Heroes | 48 | 48 | 0 | 34 / 48 / 54 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-222016-crowdfunding-campaign-archive/summary.json) |
| Star Wars FFG | 49 | 49 | 0 | 43 / 49 / 49 | Утверждённая база |
| MÖRK BORG | 50 | 50 | 0 | 44 / 50 / 53 | [Краудфандинг](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-20-192037-kickstarter-story-throughput-summary.json) |
| Starfinder 1 | 51 | 51 | 0 | 45 / 52 / 51 | Утверждённая база |
| Cities Without Number | 52 | 52 | 0 | 57 / 51 / 43 | Утверждённая база |
| ALIEN | 53 | 53 | 0 | 51 / 55 / 52 | Утверждённая база |
| Tales of Argosa / Low Fantasy Gaming | 54 | 54 | 0 | 41 / 58 / 61 | Утверждённая база |
| Level Up A5E | 55,5 | 55,5 | 0 | 49,5 / 53,5 / 58,5 | Утверждённая база |
| D&D 3.5 | 55,5 | 55,5 | 0 | 49,5 / 53,5 / 58,5 | Утверждённая база |
| WFRP 4 | 57 | 57 | 0 | 59 / 57 / 50 | Утверждённая база |
| GURPS 4 | 58 | 58 | 0 | 54 / 56 / 56 | Утверждённая база |
| Errant | 59,5 | 59,5 | 0 | 47 / 63 / 64 | Утверждённая база |
| Fallout 2d20 | 59,5 | 59,5 | 0 | 53 / 61 / 60 | Утверждённая база |
| Call of Cthulhu 7 | 61 | 61 | 0 | 61 / 60 / 55 | Утверждённая база |
| Cyberpunk RED | 62 | 62 | 0 | 62 / 62 / 57 | Утверждённая база |
| Spears of the Dawn | 63 | 63 | 0 | 52 / 64 / 65 | Утверждённая база |
| Wrath & Glory | 64 | 64 | 0 | 56 / 65 / 63 | Утверждённая база |
| Draw Steel | 65,5 | 65,5 | 0 | 60 / 66 / 66 | Утверждённая база |
| HârnMaster | 65,5 | 65,5 | 0 | 71 / 59 / 62 | Утверждённая база |
| World of Darkness 20 | 67 | 67 | 0 | 63 / 67 / 67 | Утверждённая база |
| Delta Green | 68 | 68 | 0 | 65 / 68 / 68 | Утверждённая база |
| World of Darkness 5 | 69 | 69 | 0 | 66 / 69 / 69 | Утверждённая база |
| Crucible | 70 | 70 | 0 | 64 / 71 / 71 | Утверждённая база |
| Imperium Maledictum | 71 | 71 | 0 | 67 / 70 / 70 | Утверждённая база |

## Строки прежнего рейтинга без общего места

| Игра или формат | Место создания | Статус |
|---|---:|---|
| Custom System Builder | — | Исключена по действующему критерию |
| Fate | — | Недостаточно сопоставимых входов |
| Simple Worldbuilding | — | Исключена по действующему критерию |
| Basic Fantasy RPG 4e | — | Недостаточно сопоставимых входов |
| Beyond the Wall + Further Afield | — | Недостаточно сопоставимых входов |
| Symbaroum / Davokar | — | Недостаточно сопоставимых входов |
| Through Sunken Lands | — | Недостаточно сопоставимых входов |
| Ironsworn | — | Недостаточно сопоставимых входов |
| Heroes of Adventure | — | Недостаточно сопоставимых входов |
| Wolves Upon the Coast | — | Недостаточно сопоставимых входов |
| Mutant: Year Zero | — | Недостаточно сопоставимых входов |
| NUKED! | — | Недостаточно сопоставимых входов |
| Trespasser: Dark Fantasy Tactics | — | Недостаточно сопоставимых входов |
| Other Dust | — | Недостаточно сопоставимых входов |
| Traveller | — | Недостаточно сопоставимых входов |
| Cepheus Deluxe | — | Недостаточно сопоставимых входов |
| RuneQuest | — | Недостаточно сопоставимых входов |
| Pendragon | — | Недостаточно сопоставимых входов |
| Earthdawn | — | Недостаточно сопоставимых входов |
| Mouse Guard | — | Недостаточно сопоставимых входов |
| Realms of Peril | 39 | Есть расчёт создания |
| Outcast Silver Raiders | 58 | Есть расчёт создания |
| Sundered Isles | 12 | Есть расчёт создания |
| ECO MOFOS!! | — | Недостаточно сопоставимых входов |
| Dungeon World | — | Недостаточно сопоставимых входов |
| The Broken Empires RPG | — | Недостаточно сопоставимых входов |
| Wilderfeast | — | Недостаточно сопоставимых входов |

## Подтверждённые и ограниченные кандидаты без места

| Игра | Подтверждение и предел | Наблюдение по кампании |
|---|---|---|
| Land of Eem | Наполнение и готовая игра по Mucklands: 6 миль на гекс, дневной темп зависит от рельефа. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/backerkit-2022-2026-12-03.json) | 2608 спонсоров комплекта у BackerKit; доля по компонентам неизвестна. |
| Fourthmarches RPG | Переход между региональными гексами, четверти суток, рельеф и роли похода. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/fourthmarches-quickstart-2026-08-28.json) | 60 спонсоров исходного Kickstarter. |
| FLAIL | Опубликованы связи с Hexcrawl Toolbox и работа с региональной картой; генерация проверена отдельно, сохранение/загрузка остаются непроверенными. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-05-103032-flail.json) | Сбор за игру отдельно от сборов за Toolbox. |
| Residue | Выбор неизведанного гекса, генерация местности и области по таблицам, запись на карту. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-003234-catalog-controls.json) | 812 на текущей странице, 788 в более раннем снимке; одна кампания. |
| Wrath of the Wyvern | Готовый регион и привязка найденной локации к гексу. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-103321-annual-controls.json) | 1623 спонсора исходного Kickstarter. |
| Morkin: The Lords of Midnight Solo Adventure Game | Готовые региональные гексы примерно по две мили; ориентирование и встречи при переходе. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-042702-bk2022-catalog-boundaries.json) | 651 спонсор исходного Kickstarter. |
| Down We Go (Infinite Edition) | Создание рамок карты, именование/ключ гексов и время пересечения гекса за день. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-131332-gamefound-beta-archive.json) | 409 спонсоров исходного Gamefound; отдельно от других фаз. |
| Oath Hammer | Обособленные процедуры регионального пути, наполнения гексов и встреч. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/publisher-candidate-verification/manifest.json) | 438 спонсоров за игру. |
| MIRU | Сольное создание и исследование региональных гексов. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/publisher-candidate-verification/manifest.json) | MIRU II — 878, III — 758; разные запуски одной семьи. |
| Archipélia | Морская карта из гекс-карт, исследование открытого региона. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-20-172507-launch-summary.json) | Кампания 2018 отменена; предложение 2019 хранится отдельно. |
| Twelve Years | Генерация местности и встреч во время путешествия; точный ритм первой редакции не подтверждён. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-20-192037-kickstarter-story-throughput-summary.json) | 237 спонсоров. |
| Science Vessel of Dr. Uaerom | Автор описывает сольную настольную песочницу с гекскроулом; детальная процедура остаётся открытой. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-20-192037-kickstarter-story-throughput-summary.json) | 58 спонсоров. |
| Primordial Behemoths – Rebuilding Terra | Разместить смежный участок в заданном контуре и разрешить событие местности при посещении. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-20-212016-kickstarter-continuation-verified-deliverables-and-terra-preview/primordial-behemoths-rebuilding-terra.json) | 45 спонсоров. |
| Archmage’s Gate | На готовой карте Saross перейти между размеченными гексами и открыть запись по номеру. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-051422-kickstarter-resume-gamefound-archmages-gate/candidate.json) | Формат сольной книги-игры; без оценки числа ведущих. |
| Bunnies & Burrows, 3e | Назначить масштаб и местообитание гекса, отдельно раскрывать игрокам обследованные секции. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-051422-kickstarter-resume-kickstarter-bunnies-and-burrows/candidate.json) | Самостоятельная 3-я редакция. |
| The Hero’s Journey 2e | Региональный гекскроул подтверждён в сохранённой карточке именно второй редакции. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-062011-crowdfunding-carryforward-summary.json) | Якорь кампании не переводился в M. |
| Journey to the Overland | На готовой нумерованной карте переход запускает событие по номеру клетки. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-062011-crowdfunding-carryforward-journey-to-the-overland/manifest.json) | Два подтверждённых нативных запуска, одна семья, охват людей может пересекаться. |
| Wolves of God | Региональная карта по 6 миль, время по рельефу, подготовка карты путешествия. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-062011-crowdfunding-carryforward-wolves-of-god-and-local-accessories/manifest.json) | 1225 спонсоров кампании. |
| Würm 2e | Региональные гексы подтверждены в сохранённом разборе второй редакции. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-062011-crowdfunding-carryforward-summary.json) | Локализация/издание не задаёт независимый размер аудитории. |
| GLIDE (семья) | GLIDE 2 подтверждён как самостоятельный формат регионального гекс-исследования; исходная и новая редакции разделены. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-081952-crowdfunding-independent-sources/summary.json) | Числа из разных сборов не объединялись. |
| Odyssée d’un Géant | Дорисовать открываемый гекс, сохранить его событие и продолжить маршрут. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-162109-crowdfunding-independent-text-joins/confirmed-games.json) | 164 спонсора французской локализации; оригинал и Last Giant Odyssey не суммировались. |
| Honey Hex | Выложить гексовую конфигурацию из карт и пройти от места высадки до столицы. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-191704-crowdfunding-archive-replay/honey-hex-candidate.json) | Гибрид сольной НРИ и сторителлинга; отдельно от массовых систем. |
| Fornsaga | Стартовая ферма, рельеф соседних клеток, раскрытие и движение по гексам 2,5 км. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-23-031605-crowdfunding-wood-continuation/fornsaga-candidate-v0.1.json) | 128 по ретроспективе автора, финальная страница отсутствует. |
| Labyrinth Lord (Advanced, 2018) | Подготовка карты в 6/10/24 мили, расчёт пути по рельефу, проверка потери направления. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-23-031605-crowdfunding-wood-continuation/advanced-labyrinth-lord-candidate-v0.1.json) | 497 спонсоров объединённой редакции. |
| Bethorm: the Plane of Tékumel | Самостоятельное ядро и региональные гексы Katalal; сценарий применения ограничен подтверждёнными материалами. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-212007-crowdfunding-independent-text-resume/bethorm-2014-core-and-katalal-regional-key-decisions.json) | Количество действующих ведущих неизвестно. |
| Maze Rats | Стартовое поселение и места приключений на ограниченной карте; гекс-бумага опциональна. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-072443-crowdfunding-independent-text/summary.json) | Французский смешанный комплект не даёт аудиторию одной игры. |
| Arzium Roleplaying Game | Издатель подтверждает готовую кампанию на гекс-карте и GM-генерацию; точная процедура генерации сетки неизвестна. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-152144-gamefound-2023-original-phases.json) | 3208 спонсоров Creature Caravan целиком; для НРИ число неизвестно. |
| Wardens of the Blue Rose | Предварительная карта Aldis и авторское описание раскрытия рельефа/встреч; опубликованный Quickstart не раскрывает полный переход. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-123154-backerkit-rose-archive.json) | 618 спонсоров; отдельный проект от Blue Rose AGE. |
| Укрытое море: Благословенный прилив | Готовая региональная карта островов; пределы процедуры зафиксированы в карточке кандидата. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/candidates/2026-12-05-112602-crowdrepublic-2024-ukrytoe-more-v0.1.json) | CrowdRepublic 1066486; печатную версию и бета-тест не объединять. |
| Oltréé! | Региональная сетка 8 км, зонирование и поселения; отдельно есть исторические отчёты мастеров. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/candidates/2026-12-04-193335-oltree-screen-v2.json) | Исходный краудфандинговый запуск не установлен, в итоги кампаний игра не засчитана. |
| Dungeonesque Red & White Box Sets | Источник фиксирует собственную коробочную НРИ на базе 5e и региональное применение; не переносить аудиторию на D&D 5e. [Первичные материалы и локаторы](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-212007-crowdfunding-independent-text-resume/kickstarter-publisher-later-capture-explicit-regional-hex-decisions.json) | Производная игра, отдельный кандидат без M. |

## Свидетельства по системам через дополнения

- **Legend in the Mist.** Региональный гекскроул подтверждён для лицензированного Beyond the Woods. [Карточка источника](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/2026-12-20-092517-regional-campaigns.json)
- **MAZES.** City of Skull добавляет региональные гекс-процедуры поверх базовой системы. [Карточка источника](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/candidates/2026-12-04-193335-mazes-screen-v1.json)
- **Best Left Buried.** Готовая карта и поход по гексам осушенного морского дна в Beneath the Missing Sea. [Карточка источника](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/crowdfunding/project-throughput/2026-12-22-232320-crowdfunding-residual-origins/beneath-the-missing-sea-candidate.json)
- **Troika!.** Свидетельство стороннего совместимого приключения сохранено отдельно от механик ядра. [Карточка источника](https://github.com/YuriyEmelyanov/Hexcrawl/blob/f2890fcd1fc361dce7574d12fc4b04c181787aa4/agent-work/research/candidates/2026-12-05-112602-crowdrepublic-2026-troika-v0.1.json)

Релизы на разных площадках, издания и локализации сохраняются отдельными кампаниями, а одинаковые оригинальные запуски сводятся по площадке и нативному идентификатору. Пледж-менеджеры, маркетинговые переоткрытия, тематические инструменты и материалы без самостоятельной системы отражены в реестре. У групп с идентификатором только из URL статус запуска зависит от исходного свидетельства.

[Данные сверки и ссылки на реестр](reconciliation.json) · [Проверка расчёта](verify-ranking.mjs)
