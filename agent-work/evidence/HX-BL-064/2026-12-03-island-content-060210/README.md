# Classic · остров на краю моря

[PR №531](https://github.com/YuriyEmelyanov/Hexcrawl/pull/531) · [Коммит](https://github.com/YuriyEmelyanov/Hexcrawl/commit/173f5854b0044c5951eb561e39e4546c89091922) · [Спецификация F1](../../../specs/HX-BL-064-classic-coastal-sea-F1.md)

На сохранённой карте Classic seed 42 морской клик (2,3) добавил 53 гекса. Среди них 44 водных и 9 островных с лесом, тремя наземными точками, двумя реками и тропой. У берега появилось логово на (6,1). После импорта той же карты (7,1) продолжил остров сушей, а (6,5) достроил море. Узкий экран 390 px показывает оба типа кандидатов.

[Карта из PNG](island-map.webp) · [Редактор](desktop.webp) · [Узкий экран](mobile.webp) · [Продолжение сушей](land-continuation.webp) · [Продолжение морем](marine-continuation.webp)

Отдельный вариант добавил 54 гекса воды без острова. В другой карте на островном гексе (-4,8) возникло озеро №2, а старое озеро №1 осталось на месте. Проверены сохранение и повторное открытие JSON, воспроизводимость, Undo/Redo, PNG, пустой старт Classic и сохранность принятого материка.

[Карта без острова](water-only.webp) · [Остров с озером](island-lake.webp) · [Вход для островного сценария](island-source.json) · [JSON результата](island-save.json) · [Вход с озером](lake-source.json) · [JSON с озером](lake-save.json) · [Проверки Chromium](chromium.json) · [Реки и PNG](rivers-and-png.json)
