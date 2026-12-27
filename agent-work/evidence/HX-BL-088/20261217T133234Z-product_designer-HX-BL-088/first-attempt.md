# Первый проход за двух гостей и ведущего

Сборка checkout review555-13z, head 6712f6f382a5c8f3b763779ad9893e376017bd67. Chromium /tmp/chromium, гости подключены через тестовый транспорт, остальные действия в UI. Интерфейс EN, видны отдельные строки на русском. Я выбрал значения Mind 2, Speed 5, имя Mara, деревню Eikby и объём передачи 2 для проверки. Первая попытка и ошибки вызовов браузера записаны в desktop.log. Срез первого прохода заканчивается на 31-reloaded-village-*.png. Кадры 32–33 сняты в том же браузере с изменённым размером окна.

## Два героя и перенос предмета

1. Игрок 1 → Characters → Generate hero. Появился Gart, Executioner, Speed 5, Rope ×1, Ration ×6. Игрок 2 → Characters → Enter from sheet → Name Mara → Crows sheet → Mind 2 → Create hero. Остальные поля при создании пустые. После сохранения и повторного открытия Mind был 2. Панель партии показывала Set walking speed. Go to speed field в листе Mara раскрыл секцию и привёл к Speed. После ввода 5 и сохранения партия показывала On foot · 1 hex/day.
2. Gart → Crows sheet · Executioner → Slot 1 Ordinary. При первой записи я одновременно заполнил Village Eikby. Save hero закрыл форму гостя №1 и снял выбор Gart. Вкладка Characters и карта остались в интерфейсе. Чтобы продолжить работу с раной, пришлось снова нажать Gart, затем Crows sheet · Executioner. Два нажатия нужны, чтобы вернуться к тем же контролам. Эффект видел и после последующих сохранений Gart.
3. В открытом листе Gart выбрал Rope в Item in slot 1. В листе показалось Speed 4 (wounds −1) при базовом Speed 5. Сохранил и повторно открыл лист. Выбрал Rope в Item in slot 2. Ordinary осталась в Slot 1, Rope переехала в Slot 2, после сохранения Speed показан 5, в том числе после перезагрузки. В Expedition остался Rope ×1. Для воспроизведения см. 09–12, 14 и 19.

## Какие элементы видны

- 03, гость 1 до создания. Characters, You: Игрок 1, Enter from sheet, Generate hero, Shared supplies, Empty, Add, Save access JSON, Open access JSON, на карте Party · Form party · No heroes.
- 09, гость 1 перед Save hero. Characters, выбранный Gart, Name Gart, раскрываемая секция Crows sheet · Executioner и поля листа. Перед съёмкой были заполнены Village Eikby и Ordinary в Slot 1. Нижние элементы листа доступны прокруткой, кадр снят без отдельной прокрутки к кнопке сохранения.
- 10, тот же гость после Save hero. Characters, You: Игрок 1, кнопка Gart без признака выбора, Enter from sheet, Generate hero, Shared supplies, Empty, Add, Save access JSON, Open access JSON, на карте Party · Gart, Mara · Set walking speed. Поля листа, инвентарь и кнопка Expedition недоступны до повторного выбора Gart.
- 32 и 33, открытый лист в окне 390×844 и 844×390. Изменение размера окна, ввод с нативной мобильной клавиатуры не проверялся.

## Принадлежность после переподключения

Игрок 1 открыл Expedition · transport and pets → ＋ Add → Horse и оставил Speed 10. Через Transfer в строке Ration перевёл 2 из 6 в Shared supplies. После перезагрузки обоих гостевых табов Gart видел 4 личных и 2 общих, Mara видела пустой личный инвентарь и 2 общих. В Expedition Gart остались Horse, Seats 1, Speed 10. У Mara в собственном списке лошади нет, при этом виден вариант Mounted · 1 → 3 hexes/day. Кадры 19–22.

## Деревня

В первый проход я ввёл Eikby как свободный текст в поле Village обоих листов. Затем на карте ведущего открыл Map tools → Edit → Home village и переименовал Name: Eikby в Ravenford. Карта показала Ravenford, оба листа сохранили Eikby в открытой форме и после перезагрузки. Эта ветка проверяет ручной текст. Привязка двух героев по идентификатору карты в первом проходе не установлена. Кадры 23–31.
