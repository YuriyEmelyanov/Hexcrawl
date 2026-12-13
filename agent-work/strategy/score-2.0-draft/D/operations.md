# Сопоставление правил и реализации

Первый столбец содержит ID исследователя. Ссылка над таблицей ведёт к полным входам и ожидаемым результатам. Процент — экспертная доля закрытой операции. Код ведёт к наблюдению, общей проверке или компоненту. [Шкала и ограничения](README.md).

## D02 · [D&D 5e](../../../research/top20-l1/games/DND5.json)

После повторного подключения сохранена запись «Класс и ячейки заклинаний» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| DND5-2014-001-L1-v2-draft | Добавить соседнюю область к существующей карте | 50% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| DND5-2014-002-L1-v2-draft | Выбрать физический размер гекса независимо от приближения | 25% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| DND5-2014-003-L1-v2-draft | Задать основной биом и локальное исключение | 75% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| DND5-2014-004-L1-v2-draft | Установить «Тип» при генерации, создать смежные области, выбрать гексы и разместить поселения и сельскохозяйственные точки, открыть кар | 25% | [G79](map-pass.txt) candidate click: no rivers, sea=false, mode=auto |
| DND5-2014-005-L1-v2-draft | Выделить существующие гексы воды или суши, изменить тип воды либо перекрыть пролив, подтвердить выбор типа при запросе, сохранить и отк | 50% | [G57](map-pass.txt) E6 enclosed sea is an explicit lake choice; open sea needs at least two cells |
| DND5-2014-006-L1-v2-draft | Выбрать регион и изменить согласованную пару высоты и биома. Выбрать гекс горного региона и задать местный биом. | 50% | [G68](map-pass.txt) E7 real hex geometry validates directed owner height contacts and preserves dry F1 paths |
| DND5-2014-007-L1-v2-draft | Выбрать береговую вершину конкретного озера как конец основного русла, затем довести отдельное русло от сухопутного истока до нужной ве | 50% | [G45](map-pass.txt) E5 reverse/create/delete validate physical path, counter and dependencies without mutation |
| DND5-2014-008-L1-v2-draft | Изменить уровень отображения | — | — Соответствие не подтверждено |
| DND5-2014-009-L1-v2-draft | Уточнить крупную карту | 50% | [G17](map-pass.txt) GEO2 accepted POI source adapter uses actual owner and policy row, not attachment eligibility |
| DND5-2014-011-L1-v2-draft | Выставить препятствия на границе хребта, вручную выбрать последовательность соседних гексов для дороги и подтвердить её. | 50% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| DND5-2014-013-L1-v2-draft | Ведущий создаёт или редактирует именованные руины, задаёт наблюдаемый признак и сохраняет отдельно описание ведущего. | 25% | [V67](allv.tap) point fields stay private independently of visibility and do not carry over to a replacement |
| DND5-2014-014-L1-v2-draft | Задать набор мест в области | 25% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| DND5-2014-015-L1-v2-draft | Разместить заданные мастером логовища | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| DND5-2014-016-L1-v2-draft | Открыть существующее поселение и явно выбрать относящиеся к нему источники ресурсов. | — | — Соответствие не подтверждено |
| DND5-2014-017-L1-v2-draft | Ведущий создаёт или редактирует именованные руины, задаёт наблюдаемый признак и сохраняет отдельно описание ведущего. | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| DND5-2014-020-L1-v2-draft | Отметить опасный участок местности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |

## D03 · [Pathfinder 2](../../../research/top20-l1/games/PF2.json)

После повторного подключения сохранена запись «Уровень и черты» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| PF2-RM-002-L1-v2 | Выбрать карту PF2 с гексом 12 миль угол–угол | 5% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| PF2-RM-003-L1-v2 | Задать основной биом и дополнительные объекты | 50% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| PF2-RM-004-L1-v2 | Пометить выбранные места | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| PF2-RM-010-L1-v2 | Создать новый гекс рядом с готовым | 25% | [G79](map-pass.txt) candidate click: no rivers, sea=false, mode=auto |
| PF2-RM-011-L1-v2 | Сохранить явное решение мастера об исключении | — | — Соответствие не подтверждено |
| PF2-RM-012-L1-v2 | Определить основной биом заданным броском | 5% | [V13](allv.tap) master rolls supported dice once per request and feeds one immutable author snapshot |
| PF2-RM-013-L1-v2 | Определить категорию особенности | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| PF2-RM-029-L1-v2 | Подготовить особенность подходящего окружения | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| PF2-RM-121-L1-v2 | Расширить локальную карту | 50% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| PF2-RM-122-L1-v2 | Выбрать важные для обзора объекты | — | — Соответствие не подтверждено |
| PF2-RM-123-L1-v2 | Задать берег и остров | 50% | [G57](map-pass.txt) E6 enclosed sea is an explicit lake choice; open sea needs at least two cells |
| PF2-RM-124-L1-v2 | Задать хребет и предгорья | 25% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| PF2-RM-125-L1-v2 | Подготовить реку с притоком | 50% | [G40](map-pass.txt) E7 directed heights reject new uphill owner contacts without using surrounding maxima |
| PF2-RM-126-L1-v2 | Выбрать климатический вариант существующего лесного биома | 25% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| PF2-RM-127-L1-v2 | Разместить поселения и связывающий путь | 25% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| PF2-RM-005-L1-v2 | Подготовить отдельное представление для игроков | 50% | [V44](allv.tap) a portable player map contains known geometry and personal text without hidden location or room authority |
| PF2-RM-044-L1-v2 | Отметить заснеженную горную местность | 25% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| PF2-RM-066-L1-v2 | Назначить участку принятую характеристику проходимости/опасности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF2-RM-067-L1-v2 | Назначить участку принятую характеристику проходимости/опасности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF2-RM-068-L1-v2 | Назначить участку принятую характеристику проходимости/опасности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF2-RM-069-L1-v2 | Назначить участку принятую характеристику проходимости/опасности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF2-RM-072-L1-v2 | Назначить участку принятую характеристику проходимости/опасности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF2-RM-074-L1-v2 | Назначить участку принятую характеристику проходимости/опасности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF2-RM-076-L1-v2 | Назначить участку принятую характеристику проходимости/опасности | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF2-RM-ST-002-v2 | Привязать поселение к источнику воды и пути сообщения либо явно записать исключение | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| PF2-RM-ST-004-v2 | Разместить региональный охват поселения вдоль существующего пути | 25% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| PF2-RM-ST-007-v2 | Разместить постоялый двор как место ночлега у дорожного узла | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| PF2-RM-ST-008-v2 | Назвать размещённый ориентир и связать его с поселением | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| PF2-RM-ST-009-v2 | Задать имя и тип существующего поселения | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |

## D04 · [Knave 2e](../../../research/top20-l1/games/KNAVE2.json)

После повторного подключения сохранена запись «Занятые слоты» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| KNAVE2-005-L1 | Включён профиль карты Knave 2e | 100% | [K13](target.tap) Knave profile permits mixed generation modes and refuses unknown scales, legacy injection and dangling annotations without mutation |
| KNAVE2-006-L1 | Ведущий меняет труднопроходимость выбранного гекса или участка | 75% | [K14](target.tap) Knave difficulty is sparse and detached; accepted submerged flags survive without enabling water edits |
| KNAVE2-010-L1 | Ведущий создаёт секрет S и улику C | 50% | [K15](target.tap) Legacy Knave accepts secrets without a clue and validates optional authored text |
| KNAVE2-020-L1 | Ведущий добавляет описание места в выбранный гекс или дополняет уже отмеченное место. | 75% | [K12](target.tap) Knave real generation commits content with its map, preserves world RNG and replays exact accepted snapshots |
| KNAVE2-037-L1 | Разместить святилище с простой посвящённостью | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| KNAVE2-040-L1 | Добавить редкое растение в содержимое выбранного места | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| KNAVE2-045-L1 | Уточнить применимую подсказку места по связанной таблице | — | — Соответствие не подтверждено |
| KNAVE2-051-L1 | Мастер выбирает таверну P и генерацию названия/еды. | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| KNAVE2-070-L1 | Ведущий наполняет выбранное место карты и выбирает результат таблицы вручную или броском. | 25% | [K9](target.tap) Knave content snapshots use filtered source rows and separate real d100, remain immutable and replay after JSON |
| KNAVE2-071-L1 | Ведущий собирает несколько подсказок для одного места и составляет из них описание. | 75% | [K10](target.tap) Knave granular rerolls preserve categories and siblings, consume only targeted counters and replay after JSON |
| KNAVE2-072-L1 | Ведущий добавляет альтернативный маршрут между подготовленными местами. | 25% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| KNAVE2-073-L1 | Ведущий добавляет предупреждающий признак к опасному месту. | 25% | [K15](target.tap) Legacy Knave accepts secrets without a clue and validates optional authored text |

## D05 · [Shadowdark](../../../research/top20-l1/games/SD.json)

После повторного подключения сохранена запись «Талант и свет» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| SD-CORE-001-L1 | Создать карту или применить профиль масштаба Shadowdark | 25% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| SD-CORE-002-L1 | Назначить участку принятую характеристику проходимости | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| SD-CORE-031-L1 | Ведущий готовит признаки опасного места и доступное игрокам описание | 25% | [V67](allv.tap) point fields stay private independently of visibility and do not carry over to a replacement |
| SD-CORE-041-L1 | Отметить выбранную пассивную опасность участка | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| SD-CORE-043-L1 | Дать имя выбранному месту из выбранных деталей | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| SD-CORE-046-L1 | Добавить региональный вход и справочную ссылку на подземелье | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| SD-CORE-047-L1 | Ведущий выбирает вариант результата и наносит сушу, открытое море либо русло на базовую карту. | 50% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| SD-CORE-048-L1 | Ведущий разрешает заранее заданные броски New Hex и раскрашивает соседние клетки готовой основы. | 25% | [G79](map-pass.txt) candidate click: no rivers, sea=false, mode=auto |
| SD-CORE-049-L1 | GM явно назначает danger либо выбирает таблицу132 | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| SD-CORE-050-L1 | Ведущий размещает вручную выбранную точку только на гексе, где внешняя проверка дала d6=1. | 25% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| SD-CORE-051-L1 | Ведущий наносит место из Location, проверяет привязку Development к этому месту и переоткрывает карту после переноса точек. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| SD-CORE-052-L1 | Уточнить выбранный POI темой неподвижной опасности | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| SD-CORE-053-L1 | У POI уже выбран settlement type и GM вызывает генератор имени | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| SD-CORE-058-L1 | Назвать выбранную таверну и указать простые еду/напитки | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| SD-CORE-059-L1 | Назвать конкретную лавку и выбрать её специализацию | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| SD-CORE-063-L1 | Закрепить подтверждённый постоянный объект сцены на карте | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| SD-CORE-074-L1 | Разместить выбранное логово в указанной источником среде | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| SD-CORE-079-L1 | Подготовить расположенный на карте признак и указать его скрытый источник. | 25% | [V67](allv.tap) point fields stay private independently of visibility and do not carry over to a replacement |

## D06 · [Mythic Bastionland](../../../research/top20-l1/games/MB.json)

После повторного подключения сохранена запись «Рыцарь и обет» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| MB-REALM-001-L1 | Создать регион | 75% | [M](tests.txt) Королевство, квоты, барьеры и сохранение на трёх seed |
| MB-REALM-002-L1 | Разместить или изменить барьер | 75% | [M](tests.txt) Королевство, квоты, барьеры и сохранение на трёх seed |
| MB-REALM-003-L1 | Создать край | 75% | [M](tests.txt) Королевство, квоты, барьеры и сохранение на трёх seed |
| MB-REALM-004-L1 | Заселить край мифами | 75% | [M](tests.txt) Королевство, квоты, барьеры и сохранение на трёх seed |
| MB-REALM-005-L1 | Нанести ориентиры | 75% | [M](tests.txt) Королевство, квоты, барьеры и сохранение на трёх seed |
| MB-REALM-006-L1 | Получить или перебросить Провидца при святилище | 75% | [T](catalog.json) Провидец у святилища, проверены 72 пары d6 и d12. Цепочка с рыцарем отдельно |
| MB-QS-002-L1 | Изменить описание руин и открыть карту снова | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| MB-CORE25-REALM-GRID-L1 | Создать типовое королевство Mythic Bastionland и сохранить область королевства с адресуемой сеткой. | 100% | [M](tests.txt) Королевство, квоты, барьеры и сохранение на трёх seed |
| MB-CORE25-REALM-RIVER-L1 | Нанести или проверить связную реку через край и обозначить участок, по которому можно плыть. | 25% | [G44](map-pass.txt) E5 reach edit spans region boundaries; no-op/failed source change preserves document |
| MB-CORE25-REALM-LAKES-L1 | Нанести крупные озёра на гексы королевства и сохранить границы отдельных водоёмов. | 25% | [G123](map-pass.txt) Classic Great Lake owns six water cells at the starting hex and preserves one enclosed island on redo |

## D07 · [Worlds Without Number](../../../research/top20-l1/games/WWN.json)

После повторного подключения сохранена запись «Фокус героя» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| WWN-RU-REG-001-L1 | Мастер намечает крупные реки по заданному результату d4. | 25% | [G45](map-pass.txt) E5 reverse/create/delete validate physical path, counter and dependencies without mutation |
| WWN-RU-REG-002-L1 | Мастер проверяет план/редактируемую реку в выбранном WWN regional profile. | 25% | [G40](map-pass.txt) E7 directed heights reject new uphill owner contacts without using surrounding maxima |
| WWN-RU-REG-003-L1 | Мастер проверяет предложенный directed river graph перед подтверждением. | 25% | [G47](map-pass.txt) E5 changed delta groups preserve identity and reject invalid parent, arm and overlap |
| WWN-RU-REG-004-L1 | Мастер правит форму выбранных участков двух русел. | 25% | [G44](map-pass.txt) E5 reach edit spans region boundaries; no-op/failed source change preserves document |
| WWN-RU-REG-006-L1 | Мастер включает или пропускает optional regional large-waterbody step. | 50% | [G123](map-pass.txt) Classic Great Lake owns six water cells at the starting hex and preserves one enclosed island on redo |
| WWN-RU-REG-007-L1 | Мастер подтверждает planned large lake/inland sea или запускает проверку его связей. | 25% | [G134](map-pass.txt) GL-F3-AC10: Great Lake can use an open river end across a dry bank |
| WWN-RU-REG-008-L1 | Разместить шесть выбранных значимых географических объектов соразмерно региону; применить только явно выбранную ведущим замену или искл | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| WWN-RU-KNG-001-L1 | Показать/детализировать выбранную часть региона с сохранением крупных рек/хребтов; добавить местную деталь без замены крупного объекта. | 50% | [G17](map-pass.txt) GEO2 accepted POI source adapter uses actual owner and policy row, not attachment eligibility |
| WWN-RU-KNG-002-L1 | Использовать выбранный базовый масштаб и основной тип гекса; сохранить несколько отдельных POI при смене рельефа. | 50% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| WWN-EN-REG-COAST-L1 | Мастер указывает стороны выбранной области, с которых она выходит к океану. | 25% | [G81](map-pass.txt) candidate click: no rivers, sea=false, mode=mainland |

## D08 · [Root: The Roleplaying Game](../../../research/top20-l1/games/ROOT.json)

После повторного подключения сохранена запись «Амплуа и репутация» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| ROOT-CORE-001-L1 | Ведущий выбирает подготовку нового Леса или уже готовую карту. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| ROOT-CORE-002-L1 | Ведущий определяет преобладающее сообщество очередной поляны. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| ROOT-CORE-003-L1 | Ведущий подготавливает пути новой поляны и соединяет её с Лесом. | 25% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| ROOT-CORE-004-L1 | Ведущий подбирает имя очередной поляне. | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| ROOT-TO-001-L1 | Ведущий подготавливает название и видимые признаки конкретной поляны. | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| ROOT-TO-008-L1 | Ведущий подготавливает водные объекты для Riverfolk на карте без реки и озера. | 25% | [G57](map-pass.txt) E6 enclosed sea is an explicit lake choice; open sea needs at least two cells |
| ROOT-TO-009-L1 | Ведущий расширяет озеро от выбранной начальной поляны. | 25% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| ROOT-SCOPE-M01 | Разместить крепость в выбранном гексе поляны A. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| ROOT-SCOPE-M02 | Разместить укреплённая постройка Roost в выбранном гексе поляны B. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| ROOT-SCOPE-M03 | Разместить постройки в выбранном гексе поляны A. | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| ROOT-SCOPE-M04 | Разместить место с простым сведением о жителе в выбранном гексе поляны A. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| ROOT-SCOPE-M05 | Разместить сад в выбранном гексе поляны C. | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| ROOT-SCOPE-M06 | Разместить торговый пост в выбранном гексе поляны D. | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| ROOT-SCOPE-M07 | Разместить вход в туннель в выбранном гексе поляны E. | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |

## D09 · [Old-School Essentials](../../../research/top20-l1/games/OSE.json)

После повторного подключения сохранена запись «Класс и спасброски» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| OSE-ORR-2026-001-L1 | Выбрать обзорный масштаб24мили и детализировать выбранную область в принятом базовом масштабе, сохранив крупные объекты и прежние правк | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| OSE-ORR-2026-004-L1 | Разместить выбранный базовый город и сохранить его название/положение/назначение. Рекомендовать реку или дорогу около центра, сохраняя  | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| OSE-ORR-2026-005-L1 | Разместить одно или несколько выбранных подземелий в окрестностях базы, сохранив позиции и осознанный выбор ведущего без автоматическог | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| OSE-ORR-2026-006-L1 | При подготовке выбранного города указать известные местные услуги, исправить одно сведение и сохранить его без выдумывания неизвестных  | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| OSE-ORR-2026-REGION-TERRAIN-L1 | Указать набор гексов стартовой области, нанести крупные географические объекты, при необходимости расширить карту. | 50% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| OSE-ORR-2026-WILDERNESS-LAIR-L1 | Поставить конкретное логово и подтвердить число его обитателей по профилю выбранного вида. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |

## D10 · [Cairn 2e](../../../research/top20-l1/games/CAIRN2.json)

После повторного подключения сохранена запись «Усталость и инвентарь» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| CAIRN2-PC-001-L1 | Ведущий выбирает места исходной карты для представления pointcrawl. | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| CAIRN2-PC-002-L1 | Ведущий превращает отмеченные места исходной карты в сеть возможных переходов. | 50% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| CAIRN2-SS-001-L1 | Ведущий начинает пакетную подготовку местности региона. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| CAIRN2-SS-002-L1 | Ведущий определяет исходную категорию области. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| CAIRN2-SS-003-L1 | Ведущий уточняет область и её ориентир. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| CAIRN2-SS-004-L1 | Ведущий наносит уже выбранный ориентир области. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| CAIRN2-SS-005-L1 | Ведущий подготавливает воду региона. | 25% | [G123](map-pass.txt) Classic Great Lake owns six water cells at the starting hex and preserves one enclosed island on redo |
| CAIRN2-SS-007-L1 | Ведущий задаёт опорное место и пакет остальных мест. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| CAIRN2-SS-008-L1 | Ведущий определяет категории дополнительных мест. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| CAIRN2-SS-009-L1 | Ведущий назначает обозначения подготовленным местам. | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| CAIRN2-SS-010-L1 | Ведущий наполняет выбранное место. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| CAIRN2-SS-011-L1 | Ведущий задаёт свойства известного соединения. | 25% | [G76](map-pass.txt) Discovery AC3 edits a central capital with ordinary POI history and reload |
| CAIRN2-SS-012-L1 | Ведущий связывает подготовленные места. | 25% | [G48](map-pass.txt) manual path allocates one ID and deterministic crossings without mutating input |
| CAIRN2-SS-013-L1 | Ведущий описывает конкретный путь. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |

## D11 · [Pirate Borg](../../../research/top20-l1/games/PIRATE.json)

После повторного подключения сохранена запись «Класс и дурная привычка» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| PIRATE-CORE-L1-001 | По результатам таблиц нанести остров или группу островов в выбранной акватории и сохранить физические признаки. | 25% | [G57](map-pass.txt) E6 enclosed sea is an explicit lake choice; open sea needs at least two cells |
| PIRATE-CORE-L1-002 | Нанести постоянные места и опасности на выбранные адреса острова и соседних вод. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| PIRATE-DATD-L1-001 | Перенести положения кубов и очертания суши на выбранную гекс-акваторию, нанести локальные результаты и сохранить карту. | 25% | [G36](map-pass.txt) E8 water movement preserves the waterbody and applies exact sea/lake pools |
| PIRATE-DATD-L1-002 | Подготовить региональный риф на морских и береговых гексах, выбрав его форму, глубину и места объектов. | 25% | [G36](map-pass.txt) E8 water movement preserves the waterbody and applies exact sea/lake pools |
| PIRATE-CORE-L1-003 | Создать или открыть региональную морскую карту и установить физический шаг 50 миль на гекс. | — | — Соответствие не подтверждено |
| PIRATE-CORE-L1-004 | Выбрать либо бросить местоположение судна и, если это устойчивый объект, нанести его на выбранный гекс. | 25% | [G36](map-pass.txt) E8 water movement preserves the waterbody and applies exact sea/lake pools |

## D01 · [Crows: Fortune or Death](../../../research/top20-l1/games/CROWS.json)

После повторного подключения сохранена запись «Предыстория и Effort» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| CROWS-PT3-L1-001 | Выбрать обычную карту своего сеттинга | 25% | [C](browser.json) Classic с Crows, базовый шаг 6 |
| CROWS-PT3-L1-002 | Выбрать совместимый базовый режим карты Crows | 100% | [C](browser.json) Classic с Crows, базовый шаг 6 |
| CROWS-PT3-L1-003 | Назначить среду и при необходимости климат места | 75% | [E](environment.json) Пересекающиеся признаки среды на пяти примерах |
| CROWS-PT3-L1-004 | Подготовить дорожную сеть и переправу | 50% | [G52](map-pass.txt) crossing edit requires live intersection, rejects deep ford and preserves unrelated records |
| CROWS-PT3-L1-005 | Подготовить карту известных мест и секреты ведущего | 50% | [V44](allv.tap) a portable player map contains known geometry and personal text without hidden location or room authority |
| CROWS-PT3-L1-007 | Разместить выбранную лесопилку у реки | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| CROWS-PT3-L1-009 | Связать конкретное исходное место с выбранным тайником | — | — Соответствие не подтверждено |
| CROWS-PT3-L1-011 | Разместить и назвать стартовую деревню с простым перечнем услуг | 75% | [H](browser.json) Домашняя деревня, нулевое процветание и шесть построек при расширении |
| CROWS-PT3-L1-016 | Задать или изменить процветание конкретной деревни. | 25% | [H](browser.json) Домашняя деревня, нулевое процветание и шесть построек при расширении |
| CROWS-PT3-L1-017 | Отметить заданную зону отсутствия Миазмы вокруг гекса деревни | 75% | [B](browser.json) Граница отдельного маяка I и тест №4 для деревни |
| CROWS-PT3-L1-019 | После подтверждения мастера обозначить новую деревню в выбранной руине | 25% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| CROWS-PT3-L1-022 | Использовать готовые региональные места | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| CROWS-PT3-L1-023 | Разместить выбранную готовую деревню с простыми сведениями о месте | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| CROWS-PT3-L1-024 | Разместить региональный вход с условиями подхода | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |

## D12 · [Sundered Isles](../../../research/top20-l1/games/SI.json)

После повторного подключения сохранена запись «Активы и клятва» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| SI-obs-01 | Выбрать акваторию, указать контуры основных островов и, при необходимости, меньших соседних островов. | 25% | [G123](map-pass.txt) Classic Great Lake owns six water cells at the starting hex and preserves one enclosed island on redo |
| SI-obs-02 | Указать контур и имя острова, перенести на него выбранные результаты Island Landscape. | 25% | [G57](map-pass.txt) E6 enclosed sea is an explicit lake choice; open sea needs at least two cells |
| SI-obs-03 | Выбрать берег выбранного острова и поставить именованное стартовое поселение с размером и местным занятием. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| SI-obs-04 | Выбрать 1–3 стартовых локации. Для каждой с известным положением указать конкретный гекс или позицию на берегу. | 25% | [G36](map-pass.txt) E8 water movement preserves the waterbody and applies exact sea/lake pools |
| SI-CYC-SETTLEMENT-CONTROLLER-L1 | Назначить известную контролирующую фракцию конкретному береговому поселению и сохранить карту. | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| SI-CYC-KNOWN-SEA-ROUTE-L1 | Нанести известный торговый маршрут в акватории по выбранным мастером водным участкам и сохранить его. | — | — Соответствие не подтверждено |
| SI-CYC-KNOWN-RIVER-L1 | Нанести известную реку на остров и сохранить её связь с берегом и выделенным судоходным участком, если он задан мастером. | 25% | [G45](map-pass.txt) E5 reverse/create/delete validate physical path, counter and dependencies without mutation |

## D13 · [Ashes Without Number](../../../research/top20-l1/games/AWN.json)

После повторного подключения сохранена запись «Происхождение» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| AWN-obs-01 | Создать основу региона с выбранным метрическим масштабом и заданным числом столбцов и рядов. | 25% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| AWN-obs-02 | На подготовленной карте выбрать позицию анклава и указать конкретные места воды и используемых ресурсов, если они известны. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| AWN-obs-04 | После выбора следующего направления назначить новые адреса для наполнения. Если маршрут вышел за рамку, добавить соседний участок. | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| AWN-REGION-L1-001 | Отметить выбранные гексы центра и место отдельного крупного комплекса. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| AWN-REGION-L1-002 | Выбрать участок и применить подготовительный бросок либо разместить места вручную. | 25% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| AWN-REGION-L1-003 | Задать адрес места, выбрать вид вручную или получить его по таблице d100. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| AWN-REGION-L1-004 | Подготовить карту игроков из полной карты ведущего и выбранного списка известных мест. | 50% | [V44](allv.tap) a portable player map contains known geometry and personal text without hidden location or room authority |

## D14 · [Vaults of Vaarn](../../../research/top20-l1/games/VAARN.json)

После повторного подключения сохранена запись «Происхождение и мутация» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| VAARN-HF2024-001-L1 | Ведущий выбирает гекс подготовленной карты и запускает первый этап наполнения по Hexfill2024. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| VAARN-HF2024-002-L1 | Мастер определяет вид нового места для inhabited-гекса. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| VAARN-HF2024-003-L1 | Наполнить выбранный гекс после d6=5. | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| VAARN-HF2024-004-L1 | Добавить особое содержимое выбранного гекса после d6=6 и d10=1–7. | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| VAARN-HF2024-005-L1 | Привязать подсказку или указатель особого гекса к выбранной мастером цели. | 5% | [V51](allv.tap) REF-AC05/11/13: typed table links resolve by remap or unique normalized name |
| VAARN-HF2024-006-L1 | Подготовить составное наполнение особого гекса после d10=10. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |

## D15 · [Black Sword Hack Ultimate Chaos](../../../research/top20-l1/games/BSH.json)

После повторного подключения сохранена запись «Происхождение и дары» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| BSH-obs-01 | Выбрать два начальных региона на своей гекс-карте и присвоить им имена. | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| BSH-obs-02 | На выбранной гекс-карте вручную задать соседние территории по сторонам выбранного природного рубежа. | 25% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| BSH-obs-03 | Мастер выбирает или бросает форму убежища и задаёт гекс, если убежище постоянно. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| BSH-obs-04 | Мастер выбирает характеристику 18 и указывает три уже адресуемых города. | — | — Соответствие не подтверждено |
| BSH-obs-05 | Дорисовывая карту, мастер задаёт связь с ближайшим поселением или её заготовку до выбора гекса. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |

## D16 · [Pathfinder 1](../../../research/top20-l1/games/PF1.json)

После повторного подключения сохранена запись «Класс и навыки» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| PF1-UC-001-L1 | Мастер выбирает физический профиль этой подсистемы. | 5% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| PF1-UC-002-L1 | Мастер выбирает начальную ячейку и тип или вручную указывает следующую незаполненную ячейку для подготовки. В авторской процедуре при и | 50% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| PF1-UC-003-L1 | Для нового гекса задан первый бросокd20. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| PF1-UC-004-L1 | Для того же нового гекса задан второй бросокd20. | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| PF1-UC-005-L1 | Мастер описывает неоднородную территорию. | 50% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| PF1-UC-006-L1 | Мастер задаёт смысл категорий для выбранного климата. | 25% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
| PF1-UC-008-L1 | Мастер уточняет difficult-элемент выбранного гекса. | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF1-UC-009-L1 | Мастер уточняет feature-элемент. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| PF1-UC-011-L1 | Мастер уточняет resource-элемент. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| PF1-UC-012-L1 | Мастер конкретизирует secret-элемент. | 25% | [V67](allv.tap) point fields stay private independently of visibility and do not carry over to a replacement |
| PF1-UC-013-L1 | Мастер выбирает сезон холодной пустыни. | 5% | [G72](map-pass.txt) E8 real POI move is one exact transaction with full payload and literal hex notes classic |
| PF1-UC-014-L1 | Мастер размещает settlement-гекс. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| PF1-UC-015-L1 | Мастер описывает водный гекс и берег/мост. | 50% | [G57](map-pass.txt) E6 enclosed sea is an explicit lake choice; open sea needs at least two cells |

## D17 · [Swords & Wizardry Complete](../../../research/top20-l1/games/SWC.json)

После повторного подключения сохранена запись «Класс и спасбросок» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| SWC-obs-01 | Начать с местности вокруг стартовой деревни и при необходимости пристроить соседний участок. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| SWC-obs-02 | Выбрать физический масштаб локальной региональной карты и сохранить его с картой. | 25% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| SWC-obs-03 | Поставить замок и при наличии относящееся к нему поселение по выбранным адресам. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| SWC-obs-04 | Подготовить обзор побережья или королевства в более крупном масштабе и показать на нём область локальной карты. | 25% | [S](tests.txt) Масштаб и детализация 1 миля, геометрия конкретной системы отдельно |
| SWC-obs-05 | Выбрать нанесённую крепость K, обозначить освоенную область и подготовить список малых поселений под её управлением. | — | — Соответствие не подтверждено |

## D18 · [Mausritter](../../../research/top20-l1/games/MAUS.json)

После повторного подключения сохранена запись «Состояния и ячейки» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| MAUS-obs-01 | Создать стартовую область Mausritter | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| MAUS-obs-02 | Заполнить выбранный гекс типом, ориентиром и деталью | 5% | [V45](allv.tap) REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps |
| MAUS-obs-03 | Назначить ориентиры местами приключений и подготовить ключ одного места | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| MAUS-obs-04 | Записать в таблицу слух о выбранном месте | 25% | [V51](allv.tap) REF-AC05/11/13: typed table links resolve by remap or unique normalized name |
| MAUS-obs-05 | Определить и сохранить размер мышиного поселения | 5% | [V13](allv.tap) master rolls supported dice once per request and feeds one immutable author snapshot |
| MAUS-SRD-L1-001 | Подготовить карту для игроков, выбрав известные им точки на карте мастера. | 50% | [V44](allv.tap) a portable player map contains known geometry and personal text without hidden location or room authority |
| MAUS-SRD-L1-002 | Добавить гексы в край существующей карты и нанести новое место, связанное с новой зацепкой. | 25% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |
| MAUS-SRD-L1-003 | Выбрать или бросить физическую особенность и занятие мышиного поселения. | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| MAUS-SRD-L1-004 | Указать наличие таверны или постоялого двора в карточке поселения и при необходимости выбрать имя и специалитет. | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| MAUS-SRD-L1-005 | Для выбранного поселения бросить два d12, выбрать один префикс в первой строке и один суффикс во второй, затем при необходимости отреда | 50% | [G145](map-pass.txt) real map handlers save names, keep old names on growth, and restore them on undo |

## D19 · [Salvage Union](../../../research/top20-l1/games/SALV.json)

После повторного подключения сохранена запись «Пилот и мех» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| SALV-obs-02 | Мастер явно назначает или редактирует Area Salvage у выбранной точки региона до игры. | 5% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |

## D20 · [Dungeon Crawl Classics](../../../research/top20-l1/games/DCC.json)

После повторного подключения сохранена запись «Занятие и удача» и две единицы запаса. [Данные](hero20.json).

| ID | Что сопоставляли | Доля | Проверка и предел наблюдения |
|---|---|---:|---|
| DCC-obs-01 | Выбрать гекс в обозначенных пустошах плато и поставить на нём точку руин. | 25% | [G38](map-pass.txt) E8 sparse POI names cover nonsettlements/water and preserve fallback isolation |
| DCC84-FIXED-HEX-KEY-L1 | На карте плато назначить два отдельных гекса для пирамиды и крепости, сохранить их ключи и содержимое. | 25% | [V33](allv.tap) large point descriptions fit in storage and a signed backup without leaking to players |
| DCC84-TERRAIN-TAGS-L1 | Назначить группе гексов плато категории местности из ключа кампании. | 25% | [G66](map-pass.txt) E7 App height is one atomic explicit biome pair and retains local/underwater overrides |
