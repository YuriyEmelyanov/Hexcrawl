import {selectSettingsPage} from './settings-tabs.mjs';
import {openHexcrawlTab} from './hexcrawl-tabs.mjs';
import {openEditorDetail, openEditorTab, uploadEditorMap} from './editor-tabs.mjs';
import {clickVttEntry, waitVttResume, vttSelectedTab, vttMapRestored, clickVttNewGame,openVttNewGameControl} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {buffer} from 'node:stream/consumers';
import {randomBytes} from 'node:crypto';
import {createServer as createHttpsServer} from 'node:https';
import {request as httpRequest} from 'node:http';
import {createServer as createNetServer} from 'node:net';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {chromium} from 'playwright';
import {startPreview} from '../../scripts/vtt-preview/server.mjs';

const loopback = '127.0.0.1';
const evidenceDir = resolve('reports/HX-BL-078/production-https');
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'], ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'], ['.svg', 'image/svg+xml']
]);

function listen(server, port) {
  return new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, loopback, () => {
      server.off('error', reject);
      resolveListen();
    });
  });
}

function close(server) {
  if (!server?.listening) return Promise.resolve();
  return new Promise((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
}

async function reservePort() {
  const server = createNetServer();
  await listen(server, 0);
  const port = server.address().port;
  await close(server);
  return port;
}

async function verifyGameTime({browser, editorOrigin, fixture, openRoom, invite, waitPosition}) {
  const context = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:390, height:844}});
  const master = await context.newPage();
  const guest = await context.newPage();
  try {
    await master.goto(editorOrigin);
    await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await uploadEditorMap(master, {name:'calendar-map.json',
      mimeType:'application/json', buffer:Buffer.from(JSON.stringify(fixture))});
    await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await openRoom(master);
    const link = await invite(master).getAttribute('href');
    await guest.goto(link);
    await Promise.all([waitPosition(master, '0,1'), waitPosition(guest, '0,1')]);
    await master.bringToFront();

    await selectSettingsPage(master,'widgets');
    const settings = master.locator('[data-vtt-section="widgets"]');
    const calendar = settings.locator('.vtt-calendar-settings');
    const controls = master.locator('.vtt-calendar-control');
    const effects = master.locator('[data-vtt-effects]');
    const effectPopover = effects.locator('.vtt-effect-popover');
    assert.equal(await settings.locator('button').count(),0);
    const post = async (kind, interact) => {
      const [response] = await Promise.all([master.waitForResponse(response =>
        new URL(response.url()).pathname === '/state' && response.request().method() === 'POST' &&
        response.request().postDataJSON()?.kind === kind), interact()]);
      assert.equal(response.status(), 200, 'master applied ' + kind);
      return (await response.json()).view;
    };
    const calendarCard = controls.locator('[data-vtt-calendar]');
    const weather = master.locator('[data-vtt-weather]');
    const singleRowHeight = (await calendarCard.boundingBox()).height;
    assert.equal((await weather.boundingBox()).height, singleRowHeight);
    const timeEditor = controls.locator('.vtt-calendar-editor');
    const verifyCompactEditor = async (count, screenshot) => {
      const fields = timeEditor.locator('.vtt-calendar-stepper');
      assert.equal(await fields.count(), count);
      assert.equal(await timeEditor.getByRole('textbox').count(), count);
      const box = await timeEditor.boundingBox();
      const {width} = master.viewportSize();
      assert.ok(box.x >= 0 && box.x + box.width <= width, 'the calendar editor fits the viewport');
      assert.ok(box.width <= (count === 1 ? 165 : 285), 'the editor fits its fields');
      assert.ok(box.height <= 125, 'the fields and footer fit without stacked duplicate controls');
      for (const control of await timeEditor.locator('input, button').all()) {
        await control.click({trial:true, timeout:3000});
      }
      const output = await timeEditor.locator('output').boundingBox();
      const submit = await timeEditor.getByRole('button', {name:/^(Сохранить|Save)$/}).boundingBox();
      assert.ok(output.y >= submit.y && output.y + output.height <= submit.y + submit.height, 'the delta shares the action row');
      await mkdir(evidenceDir, {recursive:true});
      await timeEditor.screenshot({path:join(evidenceDir, screenshot)});
    };
    const saveManual = () => post('set-calendar', () => timeEditor.getByRole('button', {name:/^(Сохранить|Save)$/}).click());
    const manual = async (time, setup = false) => {
      if (setup) {
        await master.setViewportSize({width:320, height:760});
        await controls.getByRole('button', {name:/^(Дата|Date):/}).click();
        await verifyCompactEditor(2, 'calendar-date-editor-320.png');
        await timeEditor.getByRole('textbox', {name:/^(День|Day)$/}).fill('31');
        await timeEditor.getByRole('textbox', {name:/^(Месяц|Month)$/}).fill('1');
        assert.equal(await timeEditor.getByRole('textbox', {name:/^(Год|Year)$/}).count(),0);
        await saveManual();
        await timeEditor.waitFor({state:'hidden'});
        const year = calendar.getByRole('checkbox', {name:/^(Год|Year)$/});
        await post('set-calendar', () => year.check());
        await controls.getByRole('button', {name:/^(Год|Year):/}).click();
        await verifyCompactEditor(1, 'calendar-year-editor-320.png');
        await timeEditor.getByRole('textbox', {name:/^(Год|Year)$/}).fill('327');
        await saveManual();
        await timeEditor.waitFor({state:'hidden'});
        await post('set-calendar', () => year.uncheck());
      }
      const hourButton = controls.locator('.vtt-calendar-hour');
      if (await hourButton.count()) await hourButton.click();
      else {
        await post('set-calendar', () => calendar.getByRole('checkbox', {name:/^(Время|Time)$/}).click());
        await hourButton.click();
      }
      if (setup) {
        await verifyCompactEditor(2, 'calendar-time-editor-320.png');
        await master.setViewportSize({width:390, height:844});
      }
      const [hour, minute] = time.split(':');
      await timeEditor.getByRole('textbox', {name:/^(Часы|Hours)$/}).fill(hour);
      await timeEditor.getByRole('textbox', {name:/^(Минуты|Minutes)$/}).fill(minute);
      return saveManual();
    };
    await manual('23:30', true);
    const formattedWeather = await post('set-weather', () => settings.locator('[data-vtt-weather-part="text"]').click());
    await weather.waitFor();
    if (formattedWeather.weather.current !== 'clear') {
      await weather.click();
      await post('set-weather', () => master.locator('[data-vtt-weather-value]').selectOption('clear'));
      await weather.click();
    }
    assert.ok((await calendarCard.boundingBox()).height > singleRowHeight);
    assert.ok((await weather.boundingBox()).height > singleRowHeight);
    const widgetWidths = async () => Promise.all([controls.locator('[data-vtt-calendar]'),weather]
      .map(async widget => (await widget.boundingBox()).width));
    const initialWidths = await widgetWidths();
    assert.equal(initialWidths[0], initialWidths[1]);
    for (const [index, selector] of ['[data-vtt-calendar]', '[data-vtt-weather]'].entries()) {
      const guestWidget = guest.locator(selector);
      await guestWidget.waitFor();
      const masterBox = await [calendarCard, weather][index].boundingBox();
      await guest.waitForFunction(({selector, height}) =>
        document.querySelector(selector)?.getBoundingClientRect().height === height,
      {selector, height:masterBox.height});
      const guestBox = await guestWidget.boundingBox();
      assert.equal(guestBox.width, initialWidths[index]);
      assert.equal(guestBox.height, masterBox.height);
    }
    const switchEffects = settings.getByRole('checkbox', {name:/^(Эффекты|Effects)$/});
    assert.equal(await switchEffects.isChecked(),false);
    await effects.waitFor({state:'detached'});
    await switchEffects.check();
    const effectToggle = effects.getByRole('button', {name:/^(Эффекты|Effects)$/});
    assert.equal((await effectToggle.boundingBox()).width, initialWidths[0]);
    assert.equal((await effectToggle.boundingBox()).height, singleRowHeight);
    await effectToggle.click();
    const create = async (name, unit = 'hours') => {
      await effectPopover.getByRole('button', {name:/^(Добавить|Add)$/}).click();
      await effectPopover.getByRole('textbox', {name:/^(Название|Name)$/}).fill(name);
      assert.equal(await effectPopover.locator('option[value="minutes"]').count(),0);
      await effectPopover.getByRole('combobox', {name:/^(Единица времени|Time unit)$/}).selectOption(unit);
      const applied = await post('set-time-effect', () => effectPopover.getByRole('button', {name:/^(Сохранить|Save)$/}).click());
      await effectPopover.getByRole('textbox', {name:/^(Название|Name)$/}).waitFor({state:'hidden'});
      return applied;
    };
    for (const name of ['Свет группы','Скрытый эффект', ...Array.from({length:17}, (_, i) => 'Срок ' + (i + 1))]) {
      await create(name);
    }
    await create('Длинное название эффекта для проверки прокрутки и размера виджетов '.repeat(2).slice(0,120),'days');
    assert.equal(await effectPopover.locator('li').count(),20);
    assert.deepEqual(await widgetWidths(),initialWidths);
    for (let attempt = 0; attempt < 3; attempt++) {
      await switchEffects.uncheck();
      assert.equal(await effects.count(), 0, 'unchecking removes the effects widget');
      assert.equal(await calendarCard.count(), 1);
      await switchEffects.check();
      assert.equal(await effects.count(), 1, 'checking mounts one effects widget');
      assert.equal(await effectPopover.count(), 0, 'the reopened widget starts closed');
      await effectToggle.click();
      assert.equal(await effectPopover.locator('li').count(), 20, 'hiding the widget preserves effects');
    }
    assert.ok(await effectPopover.locator('.vtt-effect-content').evaluate(list => list.scrollHeight > list.clientHeight));
    await effectPopover.getByRole('button', {name:/^(Добавить|Add)$/}).click();
    await mkdir(evidenceDir, {recursive:true});
    await master.screenshot({path:join(evidenceDir,'effects-master-form-mobile.jpg'),quality:85});
    await effectPopover.getByRole('button', {name:/^(Отмена|Cancel)$/}).click();
    assert.equal(await effectPopover.locator('li').count(),20);
    const editEffect = row => row.getByRole('button', {name:/^(Редактировать|Edit)$/}).click();
    const effectName = () => effectPopover.getByRole('textbox', {name:/^(Название|Name)$/});
    const longEffect = effectPopover.locator('li').filter({hasText:'Длинное название эффекта'});
    const scrollList = effectPopover.locator('.vtt-effect-content');
    await scrollList.evaluate(list => {list.scrollTop = list.scrollHeight;});
    await longEffect.getByRole('button', {name:/^(Редактировать|Edit)$/}).scrollIntoViewIfNeeded();
    const beforeCancel = await scrollList.evaluate(list => list.scrollTop);
    assert.ok(beforeCancel > 0);
    for (const cancel of [
      () => effectPopover.getByRole('button', {name:/^(Отмена|Cancel)$/}).click(),
      () => effectName().press('Escape')
    ]) {
      await editEffect(longEffect);
      await effectName().fill('Правка с отменой');
      await cancel();
      await scrollList.waitFor();
      assert.equal(await scrollList.evaluate(list => list.scrollTop), beforeCancel);
      assert.ok(await longEffect.evaluate(row => {
        const visible = row.closest('.vtt-effect-content').getBoundingClientRect();
        const bounds = row.getBoundingClientRect();
        return bounds.top < visible.bottom && bounds.bottom > visible.top;
      }));
      assert.equal(await effectPopover.getByText('Правка с отменой', {exact:true}).count(), 0);
    }
    await master.screenshot({path:join(evidenceDir,'effects-scroll-after-cancel-mobile.jpg'),quality:85});
    await scrollList.evaluate(list => {list.scrollTop = 0;});
    await master.screenshot({path:join(evidenceDir,'effects-master-list-mobile.jpg'),quality:85});
    for (const label of [/^(Дата|Date)$/, /^(Время|Time)$/]) {
      const part = calendar.getByRole('checkbox', {name:label});
      if (await part.isChecked()) await post('set-calendar', () => part.click());
    }
    const light = effectPopover.locator('li').filter({hasText:'Свет группы'});
    await post('set-time-effect', () => light.getByRole('checkbox').click());
    const playerEffects = guest.locator('#public-effects');
    const guestArchive = playerEffects.locator('.vtt-effect-archive');
    const masterArchive = effectPopover.locator('.vtt-effect-archive');
    await guestArchive.waitFor({state:'hidden'});
    await playerEffects.locator(':scope > summary').getByText('Свет группы', {exact:true}).waitFor();
    await playerEffects.locator(':scope > summary').click();
    assert.ok(!await guest.locator('[data-vtt-calendar]').isVisible());
    assert.equal(await playerEffects.locator('li').count(), 1);
    await effectPopover.getByRole('button', {name:/^(Закрыть эффекты|Close effects)$/}).click();
    const timePart = calendar.getByRole('checkbox', {name:/^(Время|Time)$/});
    await post('set-calendar', () => timePart.click());
    const earlierHour = timeEditor.getByRole('button', {name:/^(Часы|Hours) −$/});
    const laterHour = timeEditor.getByRole('button', {name:/^(Часы|Hours) \+$/});
    const shiftHour = async button => {
      await controls.locator('.vtt-calendar-hour').click();
      await button.click();
      const saved = await saveManual();
      await timeEditor.waitFor({state:'hidden'});
      return saved;
    };
    await controls.locator('.vtt-calendar-hour').click();
    await earlierHour.click();
    assert.match(await timeEditor.locator('output').textContent(), /^−1 (ч|h)$/);
    await laterHour.click();
    await laterHour.click();
    assert.match(await timeEditor.locator('output').textContent(), /^\+1 (ч|h)$/);
    const advanced = await saveManual();
    await timeEditor.waitFor({state:'hidden'});
    assert.deepEqual(advanced.calendar.date, {year:327, month:2, day:1});
    assert.equal(advanced.calendar.time, '00:30');
    assert.equal(advanced.timedEffects.filter(effect => effect.expired).length,19);
    await guestArchive.getByText('Архив · 1', {exact:true}).waitFor();
    assert.equal(await guestArchive.getAttribute('open'), null);
    assert.ok(!await guestArchive.getByText('Истёк', {exact:true}).isVisible());
    await guestArchive.locator('summary').click();
    await guestArchive.getByText('Истёк', {exact:true}).waitFor();
    await mkdir(evidenceDir, {recursive:true});
    await master.screenshot({path:join(evidenceDir, 'calendar-master-mobile.jpg'), quality:85});
    await master.setViewportSize({width:1120, height:720});
    await master.screenshot({path:join(evidenceDir, 'calendar-master-desktop.jpg'), quality:85});
    await guest.screenshot({path:join(evidenceDir, 'calendar-player-mobile.jpg'), quality:85});
    const corrected = await manual('00:00');
    assert.equal(corrected.timedEffects.filter(effect => effect.expired).length, 0,
      'rewinding into the effects’ lifetimes makes them active again');
    assert.equal(corrected.timedEffects.length, advanced.timedEffects.length);
    await playerEffects.locator('[data-vtt-active-effects]').getByText('Свет группы', {exact:true}).waitFor();
    assert.equal(await playerEffects.locator('[data-vtt-active-effects] > li').count(), 1);
    await guestArchive.waitFor({state:'hidden'});
    await effectToggle.click();
    assert.equal(await effectPopover.locator('[data-vtt-active-effects] > li').count(), 20);
    await masterArchive.waitFor({state:'hidden'});
    await effectPopover.getByRole('button', {name:/^(Закрыть эффекты|Close effects)$/}).click();
    const beforeStart = await shiftHour(earlierHour);
    assert.deepEqual(beforeStart.calendar.date, {year:327, month:1, day:31});
    assert.equal(beforeStart.calendar.time, '23:00');
    assert.equal(beforeStart.timedEffects.filter(effect => effect.pending).length, 20);
    await guestArchive.getByText('Архив · 1', {exact:true}).waitFor();
    await guestArchive.locator('summary').click();
    await guestArchive.getByText('Ещё не действует', {exact:true}).waitFor();
    assert.equal(await playerEffects.locator('[data-vtt-active-effects] > li').count(), 0);

    const afterStart = await shiftHour(laterHour);
    assert.equal(afterStart.calendar.time, '00:00');
    assert.ok(afterStart.timedEffects.every(effect => !effect.pending && !effect.expired));
    await guestArchive.waitFor({state:'hidden'});
    await playerEffects.locator('[data-vtt-active-effects]').getByText('Свет группы', {exact:true}).waitFor();
    await guest.locator('[data-vtt-calendar]').waitFor();
    await master.setViewportSize({width:390, height:844});
    await master.locator('.vtt-calendar-hour').click();
    const editor = master.locator('.vtt-calendar-editor');
    const minute = editor.getByRole('textbox', {name:/^(Минуты|Minutes)$/});
    const save = editor.getByRole('button', {name:/^(Сохранить|Save)$/});
    await minute.fill('1e1');
    assert.equal(await minute.getAttribute('aria-invalid'), 'true');
    assert.ok(await editor.getByRole('status').isVisible());
    assert.ok(await save.isDisabled());
    await master.screenshot({path:join(evidenceDir, 'calendar-minute-validation-mobile.jpg'), quality:85});
    await minute.fill('40');
    assert.equal(await minute.getAttribute('aria-invalid'), 'false');
    const advancedAgain = await post('set-calendar', () => save.click());
    assert.equal(advancedAgain.calendar.time, '00:40');
    assert.equal(advancedAgain.timedEffects.filter(effect => effect.expired).length, 19,
      'advancing past the same deadline expires the effects again');
    await guestArchive.getByText('Архив · 1', {exact:true}).waitFor();
    assert.equal(await guestArchive.getAttribute('open'), null);
    await guest.reload();
    await playerEffects.locator(':scope > summary').click();
    await guestArchive.getByText('Архив · 1', {exact:true}).waitFor();
    assert.equal(await guestArchive.getAttribute('open'), null);
    await effectToggle.click();
    assert.equal(await masterArchive.getAttribute('open'), null);
    assert.equal(await effectPopover.locator('[data-vtt-active-effects] > li').count(), 1);
    assert.ok(!await light.isVisible());
    await masterArchive.locator('summary').click();
    assert.equal(await masterArchive.locator('li:visible').count(), 19);
    await post('set-time-effect', () => light.getByRole('checkbox').click());
    await playerEffects.waitFor({state:'hidden'});

    const effectDuration = () => effectPopover.getByRole('spinbutton', {name:/^(Длительность|Duration)$/});
    const effectUnit = () => effectPopover.getByRole('combobox', {name:/^(Единица времени|Time unit)$/});
    const saveEffect = () => post('set-time-effect', () => effectPopover.getByRole('button', {name:/^(Сохранить|Save)$/}).click());
    await editEffect(longEffect);
    assert.equal(await effectUnit().inputValue(),'days');
    await effectName().fill('Свет над мостом');
    await effectUnit().selectOption('hours');
    await effectDuration().fill('3');
    await master.screenshot({path:join(evidenceDir,'effects-edit-mobile.jpg'),quality:85});
    const activeEdit = await saveEffect();
    const activeEffect = activeEdit.timedEffects.find(effect => effect.name === 'Свет над мостом');
    assert.equal(activeEffect.expired,false);
    const renamed = effectPopover.locator('li').filter({hasText:'Свет над мостом'});
    assert.match(await renamed.locator('[data-vtt-effect-remaining]').textContent(),/1 ч 50 мин|1 h 50 min/);
    await editEffect(renamed);
    await effectName().fill('Несохранённое имя');
    await effectPopover.getByRole('button', {name:/^(Отмена|Cancel)$/}).click();
    await renamed.waitFor();
    assert.deepEqual(await widgetWidths(), initialWidths);

    const shared = await post('set-time-effect', () => light.getByRole('checkbox').click());
    const oldLight = shared.timedEffects.find(effect => effect.name === 'Свет группы');
    await editEffect(light);
    await effectName().fill('Истёкший свет');
    await effectUnit().selectOption('days');
    await effectDuration().fill('2');
    const changed = (await saveEffect()).timedEffects.find(effect => effect.id === oldLight.id);
    assert.deepEqual(changed, {...oldLight, name:'Истёкший свет', amount:2, unit:'days'});
    await playerEffects.locator(':scope > summary').waitFor();
    if (await playerEffects.getAttribute('open') === null) await playerEffects.locator(':scope > summary').click();
    if (await guestArchive.getAttribute('open') === null) await guestArchive.locator('summary').click();
    await guestArchive.getByText('Истёкший свет',{exact:true}).waitFor();
    await guestArchive.getByText('Истёк',{exact:true}).waitFor();
    assert.equal(await playerEffects.locator('[data-vtt-effect-remaining]').count(),0);
    const expiredEffect = effectPopover.locator('li').filter({hasText:'Истёкший свет'});
    const restarted = (await post('set-time-effect', () =>
      expiredEffect.getByRole('button', {name:/^(Запустить заново|Restart)$/}).click())).timedEffects.find(effect => effect.id === changed.id);
    assert.equal(restarted.expired,false);
    await guestArchive.waitFor({state:'hidden'});
    await playerEffects.locator('[data-vtt-active-effects]').getByText('Истёкший свет',{exact:true}).waitFor();
    const permanent = await create('Бессрочная метка', 'indefinite');
    assert.equal(permanent.timedEffects.find(effect => effect.name === 'Бессрочная метка').endsAt,null);
    const marker = effectPopover.locator('li').filter({hasText:'Бессрочная метка'});
    const published = await post('set-time-effect', () => marker.getByRole('checkbox').click());
    assert.equal(published.timedEffects.find(effect => effect.name === 'Бессрочная метка').shared,true);
    await playerEffects.getByText('Бессрочно', {exact:true}).waitFor();
    assert.ok((await playerEffects.boundingBox()).y < (await guest.locator('[data-vtt-calendar]').boundingBox()).y);
    assert.equal(restarted.shared,true);
    assert.equal(restarted.amount,2);
    const masterHandle = effectPopover.locator('.vtt-effect-resize');
    await masterHandle.scrollIntoViewIfNeeded();
    const beforeResize = await effectPopover.boundingBox();
    const handle = await masterHandle.boundingBox();
    await master.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await master.mouse.down();
    await master.mouse.move(handle.x + handle.width / 2 - 30, handle.y + handle.height / 2 - 50, {steps:5});
    await master.mouse.up();
    const resized = await effectPopover.boundingBox();
    assert.ok(resized.width > beforeResize.width && resized.height < beforeResize.height);
    assert.ok(resized.x >= 0);
    await effectToggle.click();
    await effectToggle.click();
    assert.equal((await effectPopover.boundingBox()).width, resized.width);
    assert.equal(await masterArchive.getAttribute('open'), null);
    const guestPanel = playerEffects.locator('.vtt-effect-popover');
    const guestHandle = guestPanel.locator('.vtt-effect-resize');
    const guestBefore = await guestPanel.boundingBox();
    await guestHandle.press('ArrowLeft');
    await guestHandle.press('ArrowDown');
    const guestAfter = await guestPanel.boundingBox();
    assert.ok(guestAfter.width > guestBefore.width && guestAfter.height > guestBefore.height);
    assert.equal(await guest.locator('#position').textContent(), '0,1');
  } finally {
    await context.close();
  }
}

async function verifyCalendarInitialization({browser, editorOrigin, fixture, gameEntry}) {
  for (const mode of ['date', 'off']) {
    const context = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:1120, height:720}});
    try {
      const page = await context.newPage();
      await page.goto(editorOrigin);
      await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
      const startingMap = mode === 'off' ? {...fixture, ui:{...fixture.ui, crowsEnabled:true}} : fixture;
      await uploadEditorMap(page, {name:'calendar-start.json', mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(startingMap))});
      await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
      const creation = page.waitForResponse(response => new URL(response.url()).pathname === '/open' &&
        response.request().method() === 'POST');
      await openEditorTab(page,'hexcrawl');await gameEntry(page).click();
      const opened = await creation;
      const {masterPath} = await opened.json();
      const readMaster = async () => (await context.request.get(new URL('/state', opened.url()).href,
        {headers:{authorization:'Bearer ' + masterPath.slice('/master#'.length)}})).json();
      await page.locator('[data-vtt-map-edit]').waitFor({state:'attached'});
      await openEditorTab(page,'hexcrawl');
      await page.locator('[data-vtt-start-confirm]').waitFor();
      const starting = await readMaster();
      assert.equal(starting.position,null);
      assert.equal(starting.calendar.mode,'date-time');
      assert.match(starting.calendar.time,/^\d{2}:00$/);
      assert.deepEqual(starting.calendar.parts,['date']);
      assert.equal(starting.weather.enabled,true);
      assert.equal(starting.weather.format,'icon');
      assert.ok(starting.weather.current);
      const controls = page.locator('.vtt-calendar-control');
      const guestInvite=await page.getByRole('link', {name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
      await selectSettingsPage(page,'widgets');
      const settings = page.locator('[data-vtt-section="widgets"]');
      const visibility = settings.locator('.vtt-calendar-settings');
      const time = visibility.getByRole('checkbox', {name:/^(Время|Time)$/});
      const weather = page.locator('[data-vtt-weather]');
      await weather.locator('.vtt-weather-icon').waitFor();
      assert.equal(await weather.locator('span:not(.vtt-weather-icon)').count(),0);
      assert.equal(await controls.locator('.vtt-calendar-hour').count(),0);
      assert.equal(await time.isEnabled(),true);
      const guest = await context.newPage();
      await guest.goto(guestInvite);
      await guest.locator('[data-vtt-weather] .vtt-weather-icon').waitFor();
      assert.equal(await guest.locator('[data-vtt-weather] span:not(.vtt-weather-icon)').count(),0);
      const playerDate = guest.locator('[data-vtt-calendar]');
      await playerDate.waitFor();
      assert.equal((await playerDate.locator(':scope > *').allTextContents()).filter(Boolean).length,1);
      await mkdir(evidenceDir,{recursive:true});
      await page.setViewportSize({width:390,height:844});
      await page.screenshot({path:join(evidenceDir,'date-and-weather-before-start-mobile.jpg'),quality:85});
      const post = async (kind, interact) => {
        const [response] = await Promise.all([page.waitForResponse(response =>
          new URL(response.url()).pathname === '/state' && response.request().method() === 'POST' &&
          response.request().postDataJSON()?.kind === kind), interact()]);
        assert.equal(response.status(), 200, 'calendar setup applied ' + kind);
        return (await response.json()).view;
      };
      await post('set-calendar', () => time.click());
      await playerDate.locator('strong:not(:empty), [data-calendar-time]:not(:empty)').first().waitFor();
      await post('set-calendar', () => time.click());
      assert.equal(await controls.getByRole('combobox',{name:/^(Режим календаря|Calendar mode)$/}).count(),0);
      if (mode === 'off') await post('set-calendar', () =>
        visibility.getByRole('checkbox', {name:/^(Дата|Date)$/}).click());
      await page.locator('[data-vtt-start-confirm]').waitFor();
      await page.locator('polygon.hex[data-hex-key="0,1"]:not(.candidate)').first().click();
      assert.equal(await page.locator('[data-vtt-calendar-draft]').count(),0);
      const started = await post('place-party', () => page.locator('[data-vtt-start-confirm]').click());
      assert.equal(started.calendar.mode,'date-time');
      assert.deepEqual(started.calendar.parts, mode === 'off' ? [] : ['date']);
      assert.equal(started.calendar.time,starting.calendar.time);
      assert.deepEqual(started.weather,starting.weather);
      assert.equal(started.mapMode, mode === 'off' ? 'crows' : 'classic');
      await guest.reload();
      await guest.locator('[data-vtt-weather] .vtt-weather-icon').waitFor();
      assert.deepEqual((await readMaster()).weather,starting.weather);
      await time.waitFor();
      assert.equal(await time.isEnabled(),true);
      assert.equal(await visibility.locator('input:disabled').count(),0);
      await weather.click();
      const otherWeather = starting.weather.current === 'rain' ? 'clear' : 'rain';
      const chosen = await post('set-weather', () => page.locator('[data-vtt-weather-value]').selectOption(otherWeather));
      assert.equal(chosen.weather.current,otherWeather);
      const rolled = await post('set-weather', () => page.locator('[data-vtt-weather-roll]').click());
      assert.ok(rolled.weather.current);
      await weather.click();
      const disabledWeather = await post('set-weather', () => settings.locator('[data-vtt-weather-part="icon"]').click());
      assert.equal(disabledWeather.weather.enabled,false);
      await guest.reload();
      assert.equal((await readMaster()).weather.enabled,false);
      const editor = controls.locator('.vtt-calendar-editor');
      const saveCalendar = () => post('set-calendar', () => editor.getByRole('button', {name:/^(Сохранить|Save)$/}).click());
      if (mode === 'date') {
        await controls.getByRole('button', {name:/^(Дата|Date):/}).click();
        await editor.getByRole('textbox', {name:/^(День|Day)$/}).fill('15');
        await editor.getByRole('textbox', {name:/^(Месяц|Month)$/}).fill('1');
        assert.equal(await editor.getByRole('textbox', {name:/^(Год|Year)$/}).count(),0);
        await saveCalendar();
        await editor.waitFor({state:'hidden'});
        const year = visibility.getByRole('checkbox', {name:/^(Год|Year)$/});
        await post('set-calendar', () => year.check());
        await controls.getByRole('button', {name:/^(Год|Year):/}).click();
        await editor.getByRole('textbox', {name:/^(Год|Year)$/}).fill('327');
        await saveCalendar();
        await editor.waitFor({state:'hidden'});
        await post('set-calendar', () => year.uncheck());
      }
      if (mode === 'date') await page.screenshot({path:join(evidenceDir, 'calendar-date-only-before-clock.jpg'), quality:85});
      await post('set-calendar', () => time.click());
      await controls.locator('.vtt-calendar-hour').click();
      await editor.getByRole('textbox',{name:/^(Часы|Hours)$/}).fill('04');
      await editor.getByRole('textbox',{name:/^(Минуты|Minutes)$/}).fill('37');
      const initialized = await saveCalendar();
      assert.equal(initialized.calendar.time, '04:37');
      assert.ok(await time.isEnabled());
      const effects = page.locator('[data-vtt-effects]');
      await settings.getByRole('checkbox', {name:/^(Эффекты|Effects)$/}).check();
      await effects.getByRole('button', {name:/^(Эффекты|Effects)$/}).click();
      await effects.getByRole('button', {name:/^(Добавить|Add)$/}).click();
      await effects.getByRole('textbox', {name:/^(Название|Name)$/}).fill('Свет');
      assert.equal(await effects.locator('option[value="minutes"]').count(),0);
      const added = await post('set-time-effect', () => effects.getByRole('button', {name:/^(Сохранить|Save)$/}).click());
      assert.equal(added.timedEffects[0].unit, 'hours');
      assert.equal(added.timedEffects[0].amount, 1);
      await effects.getByRole('button', {name:/^(Закрыть эффекты|Close effects)$/}).click();
      if (mode === 'date') {
        const openDate = () => page.locator('.vtt-calendar-widget').getByRole('button', {name:/^(Дата|Date):/}).click();
        await openDate();
        const wheel = page.locator('.vtt-calendar-editor');
        const day = wheel.getByRole('textbox', {name:/^(День|Day)$/});
        const month = wheel.getByRole('textbox', {name:/^(Месяц|Month)$/});
        const save = wheel.getByRole('button', {name:/^(Сохранить|Save)$/});
        const nextMonth = wheel.getByRole('button', {name:/^(Месяц|Month) \+$/});
        await day.fill('31');
        await nextMonth.click();
        assert.equal(await day.inputValue(), '28');
        await page.screenshot({path:join(evidenceDir, 'calendar-wheel-synchronized.jpg'), quality:85});
        assert.deepEqual((await post('set-calendar', () => save.click())).calendar.date, {year:327, month:2, day:28});
        await wheel.waitFor({state:'hidden'});
        await openDate();
        await month.fill('2');
        await wheel.getByRole('button', {name:/^(День|Day) \+$/}).click();
        assert.equal(await month.inputValue(), '03');
        assert.deepEqual((await post('set-calendar', () => save.click())).calendar.date, {year:327, month:3, day:1});
        await wheel.waitFor({state:'hidden'});
        await openDate();
        await day.fill('99');
        await nextMonth.click();
        assert.equal(await day.inputValue(), '99');
        assert.equal(await day.getAttribute('aria-invalid'), 'true');
        assert.ok(await save.isDisabled());
      }
    } finally {
      await context.close();
    }
  }
}

function runBuild(env, outDir) {
  return new Promise((resolveBuild, reject) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build', '--', '--outDir', outDir], {
      env: {...process.env, ...env}, stdio: 'inherit'
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolveBuild() :
      reject(new Error(`production build failed (${signal ?? code})`)));
  });
}

async function builtAssetsContain(value, directory) {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (await builtAssetsContain(value, path)) return true;
    } else if ((await readFile(path)).includes(Buffer.from(value))) {
      return true;
    }
  }
  return false;
}

function tlsMaterial(directory) {
  const keyPath = join(directory, 'key.pem');
  const certPath = join(directory, 'cert.pem');
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-keyout', keyPath, '-out', certPath, '-subj', '/CN=127.0.0.1',
    '-addext', 'subjectAltName=IP:127.0.0.1'
  ], {stdio: 'ignore'});
  return Promise.all([readFile(keyPath), readFile(certPath)]).then(([key, cert]) => ({key, cert}));
}

function staticServer(tls, root) {
  return createHttpsServer(tls, async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'https://localhost').pathname);
      const requested = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      const fromRoot = relative(root, requested);
      if (fromRoot === '..' || fromRoot.startsWith('..' + sep) || isAbsolute(fromRoot)) throw new Error('outside build');
      const body = await readFile(requested);
      res.writeHead(200, {'content-type': contentTypes.get(extname(requested)) ?? 'application/octet-stream',
        'cache-control': 'no-store'});
      res.end(body);
    } catch {
      res.writeHead(404, {'content-type': 'text/plain; charset=utf-8'});
      res.end('Not found');
    }
  });
}

function proxyServer(tls, target) {
  return createHttpsServer(tls, (req, res) => {
    const base = target();
    if (!base) {
      res.writeHead(503).end();
      return;
    }
    const destination = new URL(req.url, base);
    const upstream = httpRequest(destination, {
      method: req.method,
      headers: {...req.headers, host: destination.host}
    }, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.once('error', error => {
      if (!res.headersSent) res.writeHead(502, {'content-type': 'text/plain; charset=utf-8'});
      res.end(error.message);
    });
    req.pipe(upstream);
  });
}

const temporary = await mkdtemp(join(tmpdir(), 'hexcrawl-vtt-production-'));
const storagePath = join(temporary, 'room.json');
const productionDist = join(temporary, 'dist');
const [editorPort, roomPort, playerPort] = await Promise.all([reservePort(), reservePort(), reservePort()]);
const editorOrigin = `https://${loopback}:${editorPort}`;
const roomOrigin = `https://${loopback}:${roomPort}`;
const playerOrigin = `https://${loopback}:${playerPort}`;
const forbiddenBuildSecret = 'HX078_REUSABLE_SERVER_SECRET_' + randomBytes(12).toString('hex');
let service;
let browser;
let editorServer;
let roomProxy;
let playerProxy;

try {
  const tls = await tlsMaterial(temporary);
  await runBuild({HEXCRAWL_VTT_PREVIEW_URL: roomOrigin, HEXCRAWL_VTT_PREVIEW_KEY: forbiddenBuildSecret}, productionDist);
  assert.equal(await builtAssetsContain(forbiddenBuildSecret, productionDist), false,
    'a reusable server credential must never be shipped in public assets');
  const startRoom = () => startPreview({storagePath, playerPort: 0, playerOrigin,
    editorOrigin: () => editorOrigin});
  service = await startRoom();
  editorServer = staticServer(tls, productionDist);
  roomProxy = proxyServer(tls, () => service?.base);
  playerProxy = proxyServer(tls, () => service?.playerBase);
  await Promise.all([
    listen(editorServer, editorPort), listen(roomProxy, roomPort), listen(playerProxy, playerPort)
  ]);

  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    downloadsPath: temporary, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
  const masterContext = await browser.newContext({ignoreHTTPSErrors: true, viewport: {width: 1120, height: 720}});
  const playerContext = await browser.newContext({ignoreHTTPSErrors: true, viewport: {width: 420, height: 700}});
  const editor = await masterContext.newPage();
  const player = await playerContext.newPage();
  await editor.goto(editorOrigin);
  await editor.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q: 0, r: 1};
  fixture.map.biomeOverrideByHexKey['0,0'] = 'desert';
  fixture.map.editorNames['poi:1:0,1'] = {ru: 'Монастырь под аркой', en: 'Monastery under the arch'};
  fixture.map.gmNotesByHexKey['0,1'] = 'Под плитой в ризнице — ключ';
  await uploadEditorMap(editor, {name: 'classic-map.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture))});
  await editor.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
  const launch = editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl|В игру|Play)$/});
  assert.ok(await launch.isVisible(), 'production build exposes the VTT entry');
  const gameEntry = page => page.getByRole('button', {name: /^(Гекскроул|Hexcrawl|В игру|Play)$/});
  const invite = page => page.getByRole('link', {name: /^(Ссылка игроков|Player link)$/});
  const tools = page => page.getByRole('button', {name: /^(Создание карты|Map tools|К редактору|Map editor)$/});
  const game = page => page.getByRole('region',{name:/^(Игра Hexcrawl|Hexcrawl game)$/});
  const openRoom = async (page, trigger = gameEntry(page), options) => {
    const url = page.url();
    await clickVttEntry(page, trigger, options);
    await invite(page).waitFor();
    assert.equal(page.url(), url, 'the game opens in the current editor tab');
    return page;
  };
  const initialMap = editor.waitForRequest(request => new URL(request.url()).pathname === '/open' &&
    request.method() === 'POST');
  const master = await openRoom(editor, launch);
  const initialArtwork = (await initialMap).postDataJSON();
  // The legacy and backup scenarios start after the master has placed the party.
  const placedArtwork = {...initialArtwork, position: fixture.ui.selectedHex, deferActivation:false};
  assert.equal(new URL(master.url()).origin, editorOrigin);
  const playerLink = await invite(master).getAttribute('href');
  assert.equal(new URL(playerLink).origin, playerOrigin);
  const installPngCapture = page => page.addInitScript(() => {
    const serialize = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (node) {
      const legend = node.querySelector?.('[data-map-legend]');
      if (legend) {
        const title = legend.querySelector('text');
        const text = document.createElement('canvas').getContext('2d');
        text.font = `${title.getAttribute('font-weight')} ${title.getAttribute('font-size')}px system-ui, sans-serif`;
        window.exportedMap = {
          labels: [...legend.querySelectorAll('[data-legend-entry]')].map(entry => entry.dataset.legendEntry),
          cells: [...node.querySelectorAll('[data-cell]')].map(entry => entry.dataset.cell),
          pois: [...node.querySelectorAll('[data-poi]')].map(entry => entry.dataset.poi),
          drafts: node.querySelectorAll('[data-proposal]').length,
          notes: node.textContent.includes('Под плитой') || node.textContent.includes('У входа разбита ступень'),
          titleFits: text.measureText(title.textContent).width + 2 * Number(title.getAttribute('x')) <=
            Number(legend.querySelector('rect').getAttribute('width')),
          trailSamples: [...legend.querySelectorAll('[data-legend-entry="Тропа"] line')].map(line => ({
            dash: line.getAttribute('stroke-dasharray'), opacity: line.getAttribute('opacity')
          }))
        };
      }
      return serialize.call(this, node);
    };
  });
  await installPngCapture(player);
  await player.goto(playerLink);
  const waitPosition = (page, expected) => page.waitForFunction(position =>
    (document.querySelector('[data-vtt-position]')?.textContent ??
      document.querySelector('#position')?.value) === position, expected);
  await Promise.all([waitPosition(master, '0,1'), waitPosition(player, '0,1')]);
  const rawMaster = await masterContext.newPage();
  try {
    await rawMaster.goto(roomOrigin+'/master');
    for (const page of [rawMaster,player]) {
      const probe = await page.evaluate(async () => {
        const {createCrowSheet} = await import('/crow-sheet.mjs');
        const {generatedProfileMask,localCrowProfile} = await import('/crow-profile-locale.mjs');
        const generated = {version:1, edition:'PT3', rolls:[1,6,1,1,1], generatedText:generatedProfileMask,
          background:'Alchemist', trait:'Alchemy: Midnight Oil'};
        const root = document.createElement('div');
        createCrowSheet(root,true).load(generated,[]);
        return {
          shown:root.querySelector('[data-crow-field="crow.background"]').value,
          raw:localCrowProfile(generated,'background',false)
        };
      });
      assert.deepEqual(probe,{shown:'Алхимик',raw:'Alchemist'},'raw HTTPS '+new URL(page.url()).pathname);
    }
  } finally {await rawMaster.close();}
  const desert = player.locator('polygon[data-cell="0,0"]');
  assert.equal(await desert.getAttribute('fill'), '#D5B980');
  assert.equal(await desert.locator('..').locator('image[data-engraving]').count(), 0);

  // F22-R02: find a painted overlap on the same river edge, at the
  // current panel geometry. A nominal fixed screen pixel no longer hits it
  // when the author workspace narrows.
  await openHexcrawlTab(master,'visibility');
  const chooseObjects = master.locator('[data-vtt-visibility-select]:visible');
  const overlapRiver = master.locator('[data-vtt-selected="river:1:0,28_24d249,14"]');
  await chooseObjects.click();
  const overlap = await master.evaluate(() => {
    const river = [...document.querySelectorAll('.rivers-layer > polyline[data-river-id="1"]')]
      .find(line => line.dataset.sourceEdge.replaceAll('.', 'd').replaceAll('|', '_') === '0,28_24d249,14');
    if (!river) return null;
    const roads = [...document.querySelectorAll('.roads-layer :is(.road-line,.trail-line,.bridge-rail,.trail-ferry-mark)')];
    const hit = (shape, point) => shape.isPointInStroke(point.matrixTransform(shape.getScreenCTM().inverse()));
    // Sample the painted river centreline; require the sampled click to be
    // inside both strokes and strictly closer to the river than the road.
    const roadsOnScreen = roads.map(shape => {
      const length = shape.getTotalLength();
      const matrix = shape.getScreenCTM();
      const n = Math.max(1, Math.ceil(length * 4));
      const points = Array.from({length:n+1}, (_,i) =>
        shape.getPointAtLength(i/n*length).matrixTransform(matrix));
      return {shape,points};
    });
    const map = river.closest('.map-viewport');
    for (let distance = .125; distance < river.getTotalLength(); distance += .125) {
      const centre = river.getPointAtLength(distance).matrixTransform(river.getScreenCTM());
      const point = new DOMPoint(Math.round(centre.x), Math.round(centre.y));
      if (!map?.contains(document.elementFromPoint(point.x,point.y))) continue;
      if (!hit(river,point)) continue;
      const paintedRoads = roadsOnScreen.filter(({shape}) => hit(shape, point));
      if (paintedRoads.length && paintedRoads.every(({points}) => points.every(p =>
        Math.hypot(p.x-point.x,p.y-point.y) > Math.hypot(centre.x-point.x,centre.y-point.y) + .25))) {
        return {x:point.x,y:point.y};
      }
    }
    return null;
  });
  assert.ok(overlap, 'fixture contains a visible shared river and road stroke with a closer river');
  await master.mouse.click(overlap.x, overlap.y);
  assert.ok(await overlapRiver.count(), 'overlapping strokes select the nearest river');
  assert.equal(await master.locator('[data-vtt-selected^="road:"]').count(), 0);
  await mkdir(evidenceDir, {recursive: true});
  await master.screenshot({path: join(evidenceDir, 'nearest-overlap-river.jpg'), quality: 85});
  const masterTouch = await masterContext.newCDPSession(master);
  await masterTouch.send('Emulation.setTouchEmulationEnabled', {enabled: true});
  try {
    await masterTouch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [overlap]});
    await masterTouch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    await overlapRiver.first().waitFor({state: 'detached'});
    assert.equal(await master.locator('[data-vtt-selected]').count(), 0, 'a repeat tap clears the same stroke');
  } finally {
    await masterTouch.send('Emulation.setTouchEmulationEnabled', {enabled: false});
    await masterTouch.detach();
  }
  await chooseObjects.click();
  // F3.1: one private author field and a browser-local note on the same POI.
  const monastery = master.locator('[data-vtt-poi-owner="poi:1:0,1"] circle');
  const pickMonastery = async () => {
    const bounds = await monastery.boundingBox();
    assert.ok(bounds);
    await master.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await master.locator('[data-vtt-point-field="name"]').waitFor();
  };
  const readGuestPoint = async page => {
    const response = await page.waitForResponse(r => new URL(r.url()).pathname === '/state' && r.request().method() === 'GET' && r.ok());
    return response.json();
  };
  const assertPrivate = async page => {
    const guest = await readGuestPoint(page);
    assert.ok(!JSON.stringify(guest).includes('Под плитой'));
    assert.ok(!JSON.stringify(guest).includes('У входа разбита ступень'));
    return guest;
  };
  const guestMonastery = page => page.locator('[data-poi="0,1"][data-vtt-note-id]');
  async function downloadGuestPng(page) {
    const section = page.locator('#player-archive-actions');
    if (await section.getAttribute('open') === null) await section.locator('summary').click();
    const [file] = await Promise.all([
      page.waitForEvent('download'), page.locator('#export-player-png').click()
    ]);
    assert.equal(file.suggestedFilename(), 'hexcrawl-player-map.png');
    const png = await readFile(await file.path());
    assert.deepEqual([...png.subarray(0,8)], [137,80,78,71,13,10,26,10]);
    const result = await page.evaluate(() => window.exportedMap);
    const visible = await page.locator('#map [data-cell]').evaluateAll(nodes => nodes.map(node => node.dataset.cell));
    assert.deepEqual(result.cells, visible);
    assert.ok(result.titleFits, 'the full legend title fits in the selected panel');
    assert.equal(result.drafts, 0);
    assert.equal(result.notes, false);
    return {png, result};
  }
  const compactMap = structuredClone(fixture);
  compactMap.ui.isMapRotated = true;
  const start = {q: 0, r: 0}, beside = {q: 1, r: 0};
  compactMap.map.regions = [{...compactMap.map.regions[0], hexes: [start, beside], heightLevel: 1, biomeId: 'mountains'}];
  compactMap.map.terrainByHexKey = {};
  compactMap.map.biomeOverrideByHexKey = {'1,0':'desert'};
  const fordKey = 'road:1:0,0_1,0';
  const compactRoom = await masterContext.request.post(roomOrigin + '/open', {
    headers: {origin: editorOrigin}, data: {save: compactMap, position: start, pois: [],
      routes: [{kind:'trail', width:2.25, points:[[-4,0],[4,0]], solid:true, faded:true, visibilityKey:fordKey, crossing:[0,0]}],
      marks: [{kind:'ford', x:0, y:0, visibilityKey:fordKey}]}
  });
  assert.equal(compactRoom.status(), 200);
  const {masterPath: compactMasterPath} = await compactRoom.json();
  const compactAuth = {origin: editorOrigin, authorization: 'Bearer ' + compactMasterPath.slice('/master#'.length)};
  const compactState = await masterContext.request.get(roomOrigin + '/state', {headers: compactAuth});
  assert.equal(compactState.status(), 200);
  const {revision: compactRevision, playerUrl: compactUrl} = await compactState.json();
  const compactGuest = await playerContext.newPage();
  try {
    await compactGuest.setViewportSize({width:390,height:844});
    await installPngCapture(compactGuest);
    await compactGuest.goto(compactUrl);
    await compactGuest.locator('#map [data-route-kind="trail"]').waitFor({state:'attached'});
    const ford = await downloadGuestPng(compactGuest);
    assert.ok(ford.result.labels.includes('Брод'));
    assert.deepEqual(ford.result.trailSamples, [{dash:'none',opacity:'0.42'}]);
    const hide = await masterContext.request.post(roomOrigin + '/state', {headers: compactAuth,
      data: {kind:'set-object-visibility', revision:compactRevision, visibility:'hide', targets:['hex:1,0',fordKey]}});
    assert.equal(hide.status(), 200);
    await compactGuest.locator('#map [data-cell="1,0"]').waitFor({state:'detached'});
    const narrow = await downloadGuestPng(compactGuest);
    assert.deepEqual(narrow.result.labels, ['Горы']);
  } finally {
    await compactGuest.close();
    await master.bringToFront();
  }
  await chooseObjects.click();
  await pickMonastery();
  const [showReply] = await Promise.all([
    master.waitForResponse(reply =>
      new URL(reply.url()).pathname === '/state' &&
      reply.request().method() === 'POST' &&
      reply.request().postDataJSON()?.kind === 'set-object-visibility'),
    master.locator('[data-vtt-visibility-show]').click(),
  ]);
  assert.equal(showReply.status(), 200, await showReply.text());
  await master.locator('[data-vtt-point-fields]').waitFor({state: 'detached'});
  await guestMonastery(player).waitFor();
  await pickMonastery();
  await master.locator('[data-vtt-point-fields]').getByText('Под плитой в ризнице — ключ', {exact:false}).waitFor();
  const closedPoint = await assertPrivate(player);
  assert.ok(!JSON.stringify(closedPoint).includes('Monastery under the arch'));
  const [fieldReply] = await Promise.all([
    master.waitForResponse(r => new URL(r.url()).pathname === '/state' && r.request().method() === 'POST'),
    master.locator('[data-vtt-point-field="name"]').click(),
  ]);
  assert.equal(fieldReply.status(), 200, await fieldReply.text());
  assert.deepEqual((await fieldReply.json()).view.pois.find(point => point.q === 0 && point.r === 1).openFields, ['name']);
  await guestMonastery(player).and(player.getByRole('button',{name:'Monastery under the arch',exact:true})).waitFor();
  await master.screenshot({path: join(evidenceDir, 'personal-notes-master.jpg'), quality: 82});
  await guestMonastery(player).click();
  const note = player.locator('#personal-note');
  await note.fill('У входа разбита ступень');
  const another = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:390,height:844}});
  try {
    const second = await another.newPage();
    await second.goto(playerLink);
    await guestMonastery(second).click();
    assert.equal(await second.locator('#personal-note').inputValue(), '');
    await second.locator('#personal-note').fill('Другая личная запись');
    assert.ok(!JSON.stringify(await assertPrivate(second)).includes('Другая личная запись'));
    await master.locator('[data-vtt-visibility-hide]').click();
    await guestMonastery(player).waitFor({state:'detached'});
    await player.setViewportSize({width:390,height:844});
    const hiddenPng = await downloadGuestPng(player);
    assert.ok(hiddenPng.result.labels.includes('Пустыня'));
    assert.ok(!hiddenPng.result.labels.includes('Монастырь') && !hiddenPng.result.pois.includes('0,1'));
    await player.setViewportSize({width:420,height:700});
    assert.equal(await player.locator('#point-title').textContent(), 'Личная заметка');
    assert.equal(await note.inputValue(), 'У входа разбита ступень');
    assert.equal(await second.locator('#personal-note').inputValue(), 'Другая личная запись');
    await pickMonastery();
    await master.locator('[data-vtt-visibility-show]').click();
    await guestMonastery(player).waitFor();
    await player.reload();
    await guestMonastery(player).click();
    assert.equal(await note.inputValue(), 'У входа разбита ступень');
    assert.equal(await player.locator('#point-title').textContent(), 'Monastery under the arch');
    assert.equal(await player.locator('#point-pictogram:visible').getAttribute('src'), await guestMonastery(player).locator('image').getAttribute('href'));
    assert.equal(await player.locator('#point-description').textContent(), '');
    await player.setViewportSize({width:390,height:844});
    assert.equal(await player.locator('.vtt-camera-tools').count(), 0);
    await player.screenshot({path: join(evidenceDir, 'personal-notes-player.jpg'), quality: 82});
    await player.setViewportSize({width:420,height:700});
    // The same known-map JSON must open on both surfaces without writing a live turn.
    const shownPng = await downloadGuestPng(player);
    assert.ok(shownPng.result.labels.includes('Пустыня'));
    assert.ok(shownPng.result.labels.includes('Монастырь') && shownPng.result.pois.includes('0,1'));
    if (process.env.HX063_PLAYER_PNG) await writeFile(process.env.HX063_PLAYER_PNG, shownPng.png);
    const [playerDownload] = await Promise.all([
      player.waitForEvent('download'), player.locator('#export-player-archive').click()
    ]);
    const playerFile = await readFile(await playerDownload.path());
    const playerData = JSON.parse(playerFile);
    const viewBeforeArchive = await assertPrivate(player);
    assert.equal(playerData.schema, 'hexcrawl-player-map');
    assert.deepEqual(playerData.notes.map(entry => entry.text), ['У входа разбита ступень']);
    assert.deepEqual(playerData.map.cells.map(cell => [cell.q,cell.r]), viewBeforeArchive.cells.map(cell => [cell.q,cell.r]));
    assert.equal(playerData.map.pois.find(point => point.q === 0 && point.r === 1).fields.name, 'Monastery under the arch');
    assert.ok(!playerFile.includes(Buffer.from('Под плитой')));
    assert.ok(!playerFile.includes(Buffer.from('Другая личная запись')));
    assert.ok(!('masterKey' in playerData) && !('playerPath' in playerData) && !('generation' in playerData));
    const transport = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:390,height:844}});
    try {
      const restoredGuest = await transport.newPage();
      await restoredGuest.goto(playerLink);
      await guestMonastery(restoredGuest).waitFor();
      await restoredGuest.locator('#player-archive-actions summary').click();
      const fileInput = {name:'player-map.json', mimeType:'application/json', buffer:playerFile};
      for (let attempt = 0; attempt < 2; attempt++) {
        const [picker] = await Promise.all([restoredGuest.waitForEvent('filechooser'), restoredGuest.getByRole('button', {name:'Открыть JSON игрока'}).click()]);
        await picker.setFiles(fileInput);
        const dialog = restoredGuest.locator('#player-archive-dialog[open]');
        await dialog.waitFor();
        assert.equal(await dialog.locator('[data-cell]').count(), playerData.map.cells.length);
        assert.equal(await dialog.locator('[data-player-archive-fields] li').textContent(), 'Monastery under the arch');
        assert.equal(await dialog.locator('[data-player-archive-notes] li').textContent(), 'У входа разбита ступень');
        if (!attempt) await restoredGuest.screenshot({path:join(evidenceDir, 'player-archive-guest.jpg'), quality:82});
        await dialog.getByRole('button', {name:'Вернуться к игре'}).click();
      }
      assert.equal(await restoredGuest.locator('#note-list li').count(), 1);
      await guestMonastery(restoredGuest).click();
      assert.equal(await restoredGuest.locator('#personal-note').inputValue(), 'У входа разбита ступень');
      await restoredGuest.locator('#import-player-archive').setInputFiles({...fileInput, buffer:Buffer.from('{"schema":"hexcrawl-player-map","version":0}')});
      await restoredGuest.locator('#player-archive-message').waitFor();
      assert.equal(await restoredGuest.locator('#personal-note').inputValue(), 'У входа разбита ступень');
      assert.equal((await assertPrivate(restoredGuest)).revision, viewBeforeArchive.revision);
      const regularEditor = await transport.newPage();
      await regularEditor.setViewportSize({width:1120,height:720});
      await regularEditor.goto(editorOrigin);
      await regularEditor.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
      await uploadEditorMap(regularEditor, fileInput);
      const snapshot = regularEditor.locator('dialog.vtt-player-archive[open]');
      await snapshot.waitFor();
      assert.equal(await snapshot.locator('[data-cell]').count(), playerData.map.cells.length);
      assert.equal(await snapshot.locator('[data-player-archive-fields] li').textContent(), 'Monastery under the arch');
      assert.equal(await snapshot.locator('[data-player-archive-notes] li').textContent(), 'У входа разбита ступень');
      await regularEditor.screenshot({path:join(evidenceDir, 'player-archive-editor.jpg'), quality:82});
      await snapshot.getByRole('button', {name:'Close', exact:true}).click();
      await snapshot.waitFor({state:'detached'});
    } finally {
      await transport.close();
    }
    await note.fill('Ступень отмечена');
    assert.equal(await note.inputValue(), 'Ступень отмечена');
    await player.locator('#delete-note').click();
    assert.equal(await note.inputValue(), '');
    await pickMonastery();
    await game(master).locator('.vtt-visibility-selection').getByRole('button', {name:'Auto', exact:true}).click();
  } finally {
    await another.close();
  }
  await chooseObjects.click();
  await openHexcrawlTab(master,'movement');
  const toolbarColor = page => page.locator('.map-toolbar').evaluate(element => getComputedStyle(element).backgroundColor);
  assert.equal(await toolbarColor(player), await toolbarColor(master), 'guest and master use the same map panel style');
  assert.equal(await player.locator('[data-vtt-player-view], [data-vtt-map-edit]').count(), 0);
  assert.equal(await player.locator('#master-controls').isVisible(), false);
  const playerViewport = player.viewportSize();
  await player.setViewportSize({width: 390, height: 844});
  const viewedWidth = () => player.locator('#map').evaluate(element => element.viewBox.baseVal.width);
  const referenceWidth = await viewedWidth();
  await player.locator('#map').hover();
  await player.mouse.wheel(0, -100);
  await player.waitForFunction(width => document.querySelector('#map').viewBox.baseVal.width < width, referenceWidth);
  await player.mouse.wheel(0, 100);
  await player.waitForFunction(width => Math.abs(document.querySelector('#map').viewBox.baseVal.width - width) < .01, referenceWidth);
  await player.setViewportSize(playerViewport);
  const beforeCells = await player.locator('[data-cell]').count();
  assert.ok(beforeCells > 0 && beforeCells < await master.locator('.map-stage svg polygon[data-hex-key]:not(.candidate)').count());
  const isState = response => new URL(response.url()).pathname === '/state';
  const previous = await player.waitForResponse(response =>
    isState(response) && response.request().method() === 'GET' && response.ok());
  const previousView = await previous.json();
  let sendProposal;
  const proposalHeld = new Promise(resolve => { sendProposal = resolve; });
  await player.route('**/state', async route => {
    if (route.request().method() === 'GET') return route.fulfill({json: previousView});
    await proposalHeld;
    await route.continue();
  });
  try {
    const applied = player.waitForResponse(response =>
      isState(response) && response.request().method() === 'POST');
    void applied.catch(() => {});
    await clickVttNeighbor(player, 2);
    await player.locator('#progress').filter({hasText: 'Отправка…'}).waitFor();
    assert.equal(await player.locator('#position').textContent(), '0,1');
    sendProposal();
    const proposal = await applied;
    assert.equal(proposal.status(), 200);
    const {view: playerView} = await proposal.json();
    assert.equal(playerView.proposal, 2);
    assert.ok(['playerPath', 'playerUrl', 'history', 'masterLines'].every(field => !Object.hasOwn(playerView, field)),
      'the command response uses the same restricted view as polling');
    await player.locator('[data-proposal="2"]').waitFor();
    await player.waitForResponse(response => isState(response) && response.request().method() === 'GET');
    assert.equal(await player.locator('[data-proposal="2"]').count(), 1, 'a stale poll cannot remove the new proposal');
    assert.equal(await player.locator('#position').textContent(), '0,1',
      'the proposal is drawn from the command response while polls carry the previous revision');
  } finally {
    sendProposal();
    await player.unrouteAll({behavior:'wait'});
  }
  await master.locator('[data-vtt-proposal="2"]').waitFor();
  await master.locator('[data-vtt-confirm]').click();
  await Promise.all([waitPosition(master, '0,0'), waitPosition(player, '0,0')]);

  let rememberedPoint;
  // Extend the same room in a second guest profile, using clicks on the map.
  const routeGuestContext = await browser.newContext({ignoreHTTPSErrors: true, viewport: {width: 1120, height: 720}});
  try {
    const routeGuest = await routeGuestContext.newPage();
    await routeGuest.goto(playerLink);
    await waitPosition(routeGuest, '0,0');
    await master.getByRole('button', {name: /^(Маршрут|Route)$/}).click();
    assert.equal(await master.locator('[data-vtt-direction]').count(), 0);
    assert.ok(await master.locator('[data-vtt-next-hex="0,1"]').count());
    const playerRoutes = [player, routeGuest].map(page => page.locator('polyline[data-proposal]'));
    for (const [index, cell] of ['0,1', '1,0', '0,0'].entries()) {
      const hex = master.locator(`polygon.hex[data-hex-key="${cell}"]:not(.candidate)`).first();
      await hex.scrollIntoViewIfNeeded();
      const bounds = await hex.boundingBox();
      assert.ok(bounds);
      await master.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      const count = index + 2;
      if (index === 0) await master.locator('[data-vtt-next-hex="1,0"]').waitFor();
      await Promise.all([master, player, routeGuest].map(page => page.waitForFunction(size => {
        const line = document.querySelector('[data-vtt-proposal] polyline, polyline[data-proposal]');
        return line?.getAttribute('points')?.trim().split(/\s+/).length === size;
      }, count)));
    }
    await Promise.all([master, player, routeGuest].map(page => waitPosition(page, '0,0')));
    await mkdir(evidenceDir, {recursive: true});
    await Promise.all([
      master.screenshot({path: join(evidenceDir, 'route-master.jpg'), quality: 76}),
      player.screenshot({path: join(evidenceDir, 'route-player.jpg'), quality: 76})
    ]);
    const watching = [master, player, routeGuest];
    for (const [index, page] of watching.entries()) {
      await page.evaluate(attribute => {
        const sequence = [];
        const observer = new MutationObserver(() => {
          const marker = document.querySelector('[' + attribute + ']');
          const position = marker?.getAttribute(attribute);
          if (position && sequence.at(-1) !== position) sequence.push(position);
          if (sequence.slice(-4).join(' ') === '0,0 0,1 1,0 0,0') {
            document.body.dataset.vttRouteObserved = 'true';
            observer.disconnect();
          }
        });
        observer.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:[attribute]});
      }, index === 0 ? 'data-vtt-party' : 'data-vtt-playback-position');
    }
    // A view-height revision may arrive during the previous accepted route.
    // The automatic model no longer offers the obsolete two fog modes.
    assert.equal(await master.locator('[data-vtt-view-mode]').count(),0);
    const highView=master.locator('[data-vtt-overview-height]');
    const originalHigh=await highView.getAttribute('aria-pressed');
    await master.locator('[data-vtt-confirm]').click();
    await Promise.all([
      master.waitForResponse(response => isState(response) && response.request().method() === 'POST' &&
        response.request().postDataJSON()?.kind === 'set-overview-height' && response.ok()),
      highView.click()
    ]);
    // Offer the next step while the previous, accepted loop is still playing.
    const offeredAfterConfirm = await routeGuest.evaluate(async () => {
      const headers = {'x-preview-room':location.pathname, 'content-type':'application/json'};
      const state = await fetch('/state', {headers}).then(response => response.json());
      return (await fetch('/state', {method:'POST', headers,
        body:JSON.stringify({kind:'propose-route', route:[5], revision:state.revision})})).status;
    });
    assert.equal(offeredAfterConfirm, 200);
    // The authoritative GM animation always plays. Guests can replay only a
    // stable connected coordinate frame; a disconnected passage settles on
    // its authorized arrival instead of animating the concealed real path.
    await master.locator('body[data-vtt-route-observed="true"]').waitFor();
    await Promise.all(watching.map(page => waitPosition(page, '0,0')));
    await Promise.all(playerRoutes.map(line => line.waitFor({state: 'attached'})));
    // Do not mistake the original three-step loop for the new single-step
    // proposal, or advance while a guest still consumes the replay stream.
    await routeGuest.waitForFunction(()=>{
      const map=document.querySelector('#map'),line=map?.querySelector('polyline[data-proposal="5"]');
      return map?.getAttribute('aria-busy')==='false'&&line?.getAttribute('points')?.trim().split(/\s+/).length===2;
    });
    // Restoring view height changes the authoritative route basis even when
    // position, visibility mode and drawn cells look identical. An arbitrary
    // successful GET may still be a cancellation snapshot with the old basis.
    // Observe the actual guest response parsing + map replacement in this
    // fixture only; the normal guest transport and renderer remain intact.
    await routeGuest.evaluate(()=>{
      const map=document.querySelector('#map'),json=Response.prototype.json,replace=map.replaceChildren;
      let parsed;
      Response.prototype.json=async function(...args){
        const body=await json.apply(this,args);
        const v=body?.view??body;
        if(Number.isSafeInteger(v?.revision)&&Number.isSafeInteger(v?.routeBasis)&&Array.isArray(v.cells)&&Object.hasOwn(v,'visibilityMode'))parsed={revision:v.revision,routeBasis:v.routeBasis,proposal:v.proposal};
        return body;
      };
      map.replaceChildren=function(...args){
        const result=replace.apply(this,args);
        if(parsed)window.__routeFixtureApplied={...parsed};
        parsed=undefined;
        return result;
      };
      window.__restoreRouteFixtureObserver=()=>{Response.prototype.json=json;delete map.replaceChildren;delete window.__routeFixtureApplied;delete window.__restoreRouteFixtureObserver;};
    });
    const masterStatePost=kind=>master.waitForResponse(response=>isState(response)&&response.ok()&&response.request().method()==='POST'&&response.request().postDataJSON()?.kind===kind);
    let authority;
    try{
      const cancelled=masterStatePost('cancel');
      await master.getByRole('button', {name: /^(Отменить ход|Cancel move)$/}).click();
      authority=(await (await cancelled).json()).view;
      await Promise.all(playerRoutes.map(line => line.waitFor({state: 'detached'})));
      if(await highView.getAttribute('aria-pressed')!==originalHigh){
        const restored=masterStatePost('set-overview-height');
        await highView.click();
        authority=(await (await restored).json()).view;
        await master.waitForFunction(value=>document.querySelector('[data-vtt-overview-height]')?.getAttribute('aria-pressed')===value,originalHigh);
      }
      assert.equal(authority.proposal,null);
      await routeGuest.waitForFunction(({revision,routeBasis})=>{
        const applied=window.__routeFixtureApplied,map=document.querySelector('#map');
        return applied?.revision>=revision&&applied.routeBasis===routeBasis&&applied.proposal===null&&map?.getAttribute('aria-busy')==='false'&&!!map.querySelector('[data-room-layer]')?.getScreenCTM();
      },{revision:authority.revision,routeBasis:authority.routeBasis});
    }finally{await routeGuest.evaluate(()=>window.__restoreRouteFixtureObserver?.());}
    await Promise.all([player, routeGuest].map(page => page.locator('[data-visibility-mode="remembered"]').waitFor()));
    const actualProposal=routeGuest.waitForResponse(response=>isState(response)&&response.request().method()==='POST'&&response.request().postDataJSON()?.kind==='propose-route');
    await clickVttNeighbor(routeGuest,5);
    const proposalResponse=await actualProposal,proposalCommand=proposalResponse.request().postDataJSON();
    assert.equal(proposalCommand.routeBasis,authority.routeBasis);assert.deepEqual(proposalCommand.route,[5]);assert.equal(proposalResponse.status(),200);
    await master.locator('[data-vtt-proposal="5"]').waitFor();
    await master.getByRole('button', {name: /^(Отменить ход|Cancel move)$/}).click();
    await Promise.all(playerRoutes.map(line => line.waitFor({state: 'detached'})));

    const guestState = page => page.evaluate(async () => {
      const response = await fetch('/state', {headers: {'x-preview-room': location.pathname}});
      return response.json();
    });
    const beforeBatch = await guestState(player);
    await openHexcrawlTab(master,'visibility');
    await master.locator('[data-vtt-visibility-select]').click();
    // Visibility selection excludes routing; inspect the route control in its own tab.
    await openHexcrawlTab(master,'movement');
    assert.equal(await master.locator('[data-vtt-movement]').getAttribute('aria-pressed'), 'false');
    await openHexcrawlTab(master,'visibility');
    const trail = await master.evaluate(() => {
      const strokes = [...document.querySelectorAll('.rivers-layer > polyline, .rivers-layer > line, .roads-layer polyline, .roads-layer line')];
      const hits = (stroke, point) => stroke.isPointInStroke(point.matrixTransform(stroke.getScreenCTM().inverse()));
      for (const stroke of strokes) {
        if (!stroke.matches('polyline.trail-line[data-road-id]')) continue;
        const matrix = stroke.getScreenCTM();
        const samples = {};
        for (let distance = 1; distance < stroke.getTotalLength() - 1; distance += .5) {
          const projected = stroke.getPointAtLength(distance).matrixTransform(matrix);
          const point = new DOMPoint(Math.round(projected.x), Math.round(projected.y));
          if (strokes.some(other => other !== stroke && hits(other, point))) continue;
          const hex = document.elementsFromPoint(point.x, point.y).find(element =>
            element.matches('polygon.hex:not(.candidate)[data-hex-key]'));
          if (!hex || document.querySelector(`[data-engraved-poi="${hex.getAttribute('data-hex-key')}"]`)) continue;
          const type = hits(stroke, point) ? 'paint' : 'gap';
          samples[type] ??= {x: point.x, y: point.y, hexKey: hex.getAttribute('data-hex-key')};
          if (samples.paint && samples.gap) {
            const segment = stroke.dataset.sourceSegment.replaceAll('|', '_');
            return {...samples, roadKey: `road:${stroke.dataset.roadId}:${segment}`};
          }
        }
      }
      return null;
    });
    assert.ok(trail, 'fixture contains an unobstructed dashed trail');
    await master.mouse.click(trail.gap.x, trail.gap.y);
    assert.ok(await master.locator(`[data-vtt-selected="hex:${trail.gap.hexKey}"]`).count(), 'gap selects the hex: ' + JSON.stringify(trail) + ' selected=' + await master.locator('[data-vtt-selected]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-vtt-selected'))));
    assert.equal(await master.locator(`[data-vtt-selected="${trail.roadKey}"]`).count(), 0, 'gap does not select the trail');
    await master.mouse.click(trail.gap.x, trail.gap.y);
    await master.mouse.click(trail.paint.x, trail.paint.y);
    const selectedTrail = master.locator(`[data-vtt-selected="${trail.roadKey}"][stroke-dasharray]`);
    assert.ok(await selectedTrail.count(), 'a painted dash selects the trail and highlights its dashed stroke');
    assert.ok(await master.locator(`[data-vtt-object="${trail.roadKey}"][stroke-dasharray]`).count(), 'visibility overlay keeps the dash pattern');
    await master.mouse.click(trail.paint.x, trail.paint.y);

    // New sight can already expose high landmarks which the legacy radius
    // missed. Select a genuinely unknown point, not just a non-current hex.
    const unknownPoiKey=await master.locator('.emoji-layer > [data-vtt-poi-owner]').evaluateAll((nodes,known)=>{
      const seen=new Set(known);
      const candidate=nodes.find(node=>!seen.has(node.getAttribute('data-engraved-poi')));
      return candidate?.getAttribute('data-engraved-poi')??null;
    },beforeBatch.pois.map(point=>point.q+','+point.r));
    assert.ok(unknownPoiKey,'fixture contains a still-unknown point under connected sight');
    const selectors = [
      'polygon.hex[data-hex-key="0,0"]:not(.candidate)',
      '.rivers-layer > polyline[data-river-id]',
      '.roads-layer polyline[data-road-id]',
      `.emoji-layer > [data-vtt-poi-owner][data-engraved-poi="${unknownPoiKey}"]`
    ];
    const families = ['hex:', 'river:', 'road:', 'poi:'];
    const pickMapTargets = async () => {
      for (const [index, selector] of selectors.entries()) {
        const geometry = master.locator(selector).first();
        await geometry.scrollIntoViewIfNeeded();
        const point = await geometry.evaluate((element, family) => {
          const shape = element instanceof SVGGeometryElement ? element : element.querySelector('circle');
          const matrix = shape.getScreenCTM();
          if (shape instanceof SVGPolylineElement) {
            const middle = shape.getTotalLength() / 2;
            let position = shape.getPointAtLength(middle);
            for (let offset = .25; !shape.isPointInStroke(position) && offset <= 5; offset += .25) {
              position = shape.getPointAtLength(middle + offset);
            }
            const {x, y} = position.matrixTransform(matrix);
            return {x, y};
          }
          const bounds = shape.getBBox();
          const {x, y} = new DOMPoint(bounds.x + bounds.width * (family === 'hex:' ? .2 : .5), bounds.y + bounds.height / 2).matrixTransform(matrix);
          return {x, y};
        }, families[index]);
        await master.mouse.click(point.x, point.y);
        const selected = master.locator(`[data-vtt-selected^="${families[index]}"]`);
        assert.ok(await selected.count(), `direct click selects ${families[index]}`);
        if (index === 0) {
          await master.mouse.click(point.x, point.y);
          assert.equal(await selected.count(), 0, 'second click removes the selected hex');
          await master.mouse.click(point.x, point.y);
        }
        assert.match(await master.locator('[data-vtt-selection-count]').textContent(), new RegExp(`${index + 1}$`));
      }
    };
    await pickMapTargets();
    assert.equal(await master.locator('[data-vtt-visibility-choice], .vtt-visibility-legend, text[data-vtt-object]').count(), 0);
    await master.screenshot({path: join(evidenceDir, 'mixed-selection-master.jpg'), quality: 78});
    const changeVisibility = async button => {
      const [reply] = await Promise.all([
        master.waitForResponse(response => isState(response) && response.request().method() === 'POST'),
        button.click()
      ]);
      assert.equal(reply.status(), 200);
      return (await reply.json()).view.revision;
    };
    const shownRevision = await changeVisibility(master.locator('[data-vtt-visibility-show]'));
    assert.equal(shownRevision, beforeBatch.revision + 1);
    const shown = await guestState(player);
    assert.deepEqual(await guestState(routeGuest), shown);
    assert.ok(shown.pois.length > beforeBatch.pois.length);
    assert.ok(shown.routes.length > beforeBatch.routes.length);
    assert.ok(!JSON.stringify(shown).includes('visibilityKey'));
    await routeGuest.waitForFunction(n => document.querySelectorAll('[data-poi]').length >= n, shown.pois.length);
    await routeGuest.screenshot({path: join(evidenceDir, 'mixed-selection-player.jpg'), quality: 76});
    await pickMapTargets();
    const hiddenRevision = await changeVisibility(master.locator('[data-vtt-visibility-hide]'));
    assert.equal(hiddenRevision, shownRevision + 1);
    const hidden = await guestState(player);
    assert.deepEqual(await guestState(routeGuest), hidden);
    assert.ok(hidden.pois.length < shown.pois.length);
    assert.ok(hidden.routes.length < shown.routes.length);
    assert.ok(!hidden.cells.some(({q, r}) => q === 0 && r === 0));
    assert.deepEqual(hidden.position, shown.position);
    await pickMapTargets();
    await changeVisibility(master.locator('.vtt-visibility-selection').getByRole('button', {name: /^(Авто|Auto)$/}));
    await pickMapTargets();
    await changeVisibility(master.locator('[data-vtt-visibility-show]'));
    await pickMapTargets();
    await changeVisibility(master.locator('.vtt-visibility-selection').getByRole('button', {name: /^(Авто|Auto)$/}));
    await master.locator('[data-vtt-visibility-select]').click();
    const current = await guestState(player);
    rememberedPoint = shown.pois.find(point => !beforeBatch.pois.some(visible => visible.q === point.q && visible.r === point.r));
    assert.ok(rememberedPoint, 'manual reveal disclosed a previously unknown point');
    assert.ok(current.pois.some(point=>point.q===rememberedPoint.q&&point.r===rememberedPoint.r),
      'Auto retains the observed point in the currently connected knowledge');
    const highMode = master.locator('[data-vtt-overview-height]');
    const initialHeight=await highMode.getAttribute('aria-pressed');
    await master.route('**/state', async route => {
      if (route.request().method() === 'POST') await route.fulfill({status:503, json:{error:'Room storage unavailable'}});
      else await route.continue();
    });
    try {
      await highMode.click();
      await game(master).getByRole('alert').waitFor();
      assert.equal((await guestState(player)).revision, current.revision);
      assert.equal(await highMode.getAttribute('aria-pressed'), initialHeight);
    } finally {
      await master.unroute('**/state');
    }
    const expectPoint = async (expectedPoint) => {
      await Promise.all([player, routeGuest].map(page => page.locator('[data-visibility-mode="remembered"]').waitFor()));
      const view = await guestState(player);
      assert.deepEqual(await guestState(routeGuest), view);
      assert.equal(view.visibilityMode, 'remembered');
      assert.equal(view.pois.some(point => point.q === rememberedPoint.q && point.r === rememberedPoint.r), expectedPoint);
      assert.ok(['history', 'mapMemory', 'visibilityOverrides', 'masterLines','overview'].every(field => !Object.hasOwn(view, field)));
      return view;
    };
    await expectPoint(true);
    const viewButton = master.locator('[data-vtt-player-view]');
    const rememberedKey = `${rememberedPoint.q},${rememberedPoint.r}`;
    for (const [guest, size] of [[player, 'narrow'], [routeGuest, 'wide']]) {
      const map = guest.locator('#map');
      const frame = () => map.getAttribute('viewBox');
      const initial = await frame();
      await map.hover();
      await guest.mouse.wheel(0, 100);
      await guest.waitForFunction(frame => document.querySelector('#map').getAttribute('viewBox') !== frame, initial);
      const zoomed = await frame();
      await guest.screenshot({path:join(evidenceDir, `remembered-map-${size}.jpg`), quality:79});
      await map.press('ArrowRight');
      const panned = await frame();
      assert.notEqual(panned, zoomed);
      const bounds = await map.boundingBox();
      const beforeDrag = await guestState(guest);
      await guest.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await guest.mouse.down();
      await guest.mouse.move(bounds.x + bounds.width / 2 + 50, bounds.y + bounds.height / 2, {steps: 5});
      await guest.mouse.up();
      assert.notEqual(await frame(), panned);
      assert.equal((await guestState(guest)).revision, beforeDrag.revision, 'panning cannot send a move');
      const focal = {x: Math.round(bounds.x + bounds.width * .67), y: Math.round(bounds.y + bounds.height * .42)};
      const project = point => map.evaluate((svg, {x, y}) => {
        const world = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
        return [world.x, world.y];
      }, point);
      const beforeAnchor = await project(focal);
      const beforeWheel = Number((await frame()).split(' ')[2]);
      await guest.mouse.move(focal.x, focal.y);
      await guest.mouse.wheel(0, -120);
      await guest.waitForFunction(width => document.querySelector('#map').viewBox.baseVal.width < width, beforeWheel);
      const afterAnchor = await project(focal);
      assert.ok(Math.hypot(afterAnchor[0] - beforeAnchor[0], afterAnchor[1] - beforeAnchor[1]) < .02,
        'wheel zoom keeps the map point under the cursor');
      if (size === 'narrow') {
        const cdp = await guest.context().newCDPSession(guest);
        const center = {x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2};
        const touches = radius => [-1, 1].map((sign, index) => ({x: center.x + sign * radius, y: center.y, id: index}));
        const beforePinch = Number((await frame()).split(' ')[2]);
        try {
          await cdp.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 2});
          await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: touches(27)});
          await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: touches(49)});
          await guest.waitForFunction(width => document.querySelector('#map').viewBox.baseVal.width < width,
            beforePinch, {timeout: 3000});
        } finally {
          await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
          await cdp.send('Emulation.setTouchEmulationEnabled', {enabled: false});
          await cdp.detach();
        }
        assert.equal((await guestState(guest)).revision, beforeDrag.revision, 'pinching cannot send a move');
      }
    }
    await master.locator(`[data-vtt-object^="poi:"][data-vtt-object*=":${rememberedKey}:"][data-vtt-object-visibility="earlier"]`).first().waitFor({state:'attached'});
    assert.ok(await master.locator('[data-vtt-object^="hex:"][data-vtt-object-visibility="current"]').count());
    assert.ok(await master.locator('[data-vtt-object^="river:"]').count());
    const camera = () => master.locator('.map-viewport').evaluate(element => {
      const svg = element.querySelector('.map-stage > svg');
      return [element.scrollLeft, element.scrollTop, svg.style.transform, svg.getAttribute('viewBox')];
    });
    const masterCamera = await camera();
    await master.screenshot({path: join(evidenceDir, 'visibility-legend-master.jpg'), quality: 79});
    const artwork = page => page.locator('[data-room-layer]').evaluate(layer => ({
      cells: [...layer.querySelectorAll('[data-cell]')].map(el => [el.dataset.cell, el.getAttribute('fill'), el.getAttribute('points')]),
      rememberedFog: [...layer.querySelectorAll('[data-remembered-fog]')].map(el =>
        [el.dataset.rememberedFog, getComputedStyle(el).fill, getComputedStyle(el).fillOpacity]),
      textures: [...layer.querySelectorAll('[data-terrain-blend]')].map(el => el.getAttribute('href')),
      routes: [...layer.querySelectorAll('[data-route-kind]')].map(el => [el.dataset.routeKind, el.getAttribute('points'), el.getAttribute('stroke')]),
      points: [...layer.querySelectorAll('[data-poi]')].map(el => [el.dataset.poi, el.querySelector('image').getAttribute('href')]),
      marks: [...layer.querySelectorAll('[data-mark-kind]')].map(el => el.dataset.markKind),
      party: layer.querySelector('[data-party]').outerHTML
    }));
    const projectionReply = master.waitForResponse(response => new URL(response.url()).searchParams.get('view') === 'player' && response.ok());
    await viewButton.click();
    const projection = await (await projectionReply).json();
    assert.deepEqual(projection, await guestState(player));
    assert.deepEqual(projection, await guestState(routeGuest));
    await master.locator('[data-vtt-player-projection="ready"]').waitFor();
    assert.equal(await master.locator('polygon.hex:not(.candidate)').count(), 0, 'master artwork is removed during guest view');
    assert.equal(await master.locator('[data-vtt-object]').count(), 0);
    const rememberedArtwork = await artwork(master);
    assert.ok(projection.rememberedKeys.length, 'the room includes previously seen terrain');
    assert.deepEqual(rememberedArtwork.rememberedFog,
      projection.rememberedKeys.map(key => [key, 'rgb(25, 41, 52)', '0.24']),
      'the terrain overlay matches the remembered hexes only');
    assert.deepEqual(rememberedArtwork, await artwork(player));
    assert.deepEqual(rememberedArtwork, await artwork(routeGuest));
    assert.deepEqual(await camera(), masterCamera);
    await master.screenshot({path: join(evidenceDir, 'eyes-of-players-master.jpg'), quality: 79});
    await routeGuest.screenshot({path: join(evidenceDir, 'eyes-of-players-guest.jpg'), quality: 78});
    // Explicit hiding is independent of remembered terrain, and master
    // preview, both guests and the authorization boundary must agree.
    await viewButton.click();
    const chooseRemembered=async()=>{
      if(await master.locator('[data-vtt-visibility-select]').getAttribute('aria-pressed')!=='true')await master.locator('[data-vtt-visibility-select]').click();
      const marker=master.locator(`.emoji-layer > [data-engraved-poi="${rememberedKey}"]`).first();
      await marker.scrollIntoViewIfNeeded();
      const p=await marker.evaluate(el=>{
        const circle=el.querySelector('circle'),b=circle.getBBox();
        const point=new DOMPoint(b.x+b.width/2,b.y+b.height/2).matrixTransform(circle.getScreenCTM());
        return {x:point.x,y:point.y};
      });
      await master.mouse.click(p.x,p.y);
      assert.ok(await master.locator('[data-vtt-selected^="poi:"]').count());
    };
    await chooseRemembered();
    await changeVisibility(master.locator('[data-vtt-visibility-hide]'));
    await master.locator('[data-vtt-visibility-select]').click();
    const hiddenView=await expectPoint(false);
    await viewButton.click();
    await master.locator('[data-vtt-player-projection="ready"]').waitFor();
    assert.equal(await master.locator(`[data-vtt-player-projection] [data-poi="${rememberedKey}"]`).count(), 0);
    const hiddenArtwork = await artwork(master);
    // Each guest polls asynchronously. The payload must already match the
    // authoritative projection, then the DOM must converge to that exact art.
    assert.deepEqual(hiddenView, await guestState(player));
    assert.deepEqual(hiddenView, await guestState(routeGuest));
    for (const guest of [player,routeGuest]) {
      const deadline=Date.now()+15000;
      let actual=await artwork(guest);
      while(JSON.stringify(actual)!==JSON.stringify(hiddenArtwork)&&Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,100));
        actual=await artwork(guest);
      }
      assert.deepEqual(hiddenArtwork,actual,'guest rendered exactly the hidden projection');
    }
    await viewButton.click();
    assert.ok(await master.locator('polygon.hex:not(.candidate)').count());
    assert.deepEqual(await camera(), masterCamera);
    assert.equal((await guestState(player)).visibilityMode, 'remembered', 'leaving local player view does not change automatic visibility');
    await chooseRemembered();
    await changeVisibility(master.locator('[data-vtt-visibility-show]'));
    await chooseRemembered();
    await changeVisibility(master.locator('.vtt-visibility-selection').getByRole('button',{name:/^(Авто|Auto)$/}));
    if(await master.locator('[data-vtt-visibility-select]').getAttribute('aria-pressed')==='true')await master.locator('[data-vtt-visibility-select]').click();
    await expectPoint(true);
    const originalViewport = master.viewportSize();
    const beforeCameraActions = await guestState(player);
    await viewButton.click();
    await master.locator('[data-vtt-player-projection="ready"]').waitFor();
    for (const [size, viewport] of [['wide', originalViewport], ['narrow', {width: 390, height: 844}]]) {
      await master.setViewportSize(viewport);
      const previous = await camera();
      await master.locator('.map-viewport').hover();
      await master.mouse.wheel(0, -100);
      await master.waitForFunction(transform =>
        document.querySelector('.map-stage > svg').style.transform !== transform, previous[2]);
      assert.equal(await master.locator('.vtt-camera-tools').count(), 0);
      await master.screenshot({path:join(evidenceDir, `master-camera-controls-${size}.jpg`), quality:79});
    }
    await master.setViewportSize(originalViewport);
    await viewButton.click();
    assert.equal((await guestState(player)).revision, beforeCameraActions.revision, 'master camera commands cannot change room state');
  } finally {
    await routeGuestContext.close();
  }

  // A tab opened from the existing editor starts with a copy of its session
  // state. A second game must keep its binding separate after both reload.
  const [secondEditor] = await Promise.all([
    editor.waitForEvent('popup'),
    editor.evaluate(() => { window.open(location.href, '_blank'); })
  ]);
  await vttMapRestored(secondEditor).waitFor({state:'attached'});
  // window.open clones this tab's session marker. Observe the same game
  // before explicitly moving only the copy to the editor for a new map.
  await waitVttResume(secondEditor, await vttSelectedTab(editor));
  assert.equal(await invite(secondEditor).getAttribute('href'), playerLink);
  await tools(secondEditor).click();
  const secondFixture = structuredClone(fixture);
  secondFixture.ui.selectedHex = {q: 1, r: 1};
  await uploadEditorMap(secondEditor, {name: 'second-map.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(secondFixture))});
  await secondEditor.locator('[data-selected-hex="1,1"]').waitFor({state: 'attached'});
  const secondMaster = await openRoom(secondEditor);
  const secondPlayerLink = await invite(secondMaster).getAttribute('href');
  assert.notEqual(secondPlayerLink, playerLink, 'two games on the same map receive independent rooms');
  const secondPlayer = await playerContext.newPage();
  await secondPlayer.goto(secondPlayerLink);
  await Promise.all([waitPosition(secondMaster, '1,1'), waitPosition(secondPlayer, '1,1')]);
  await waitPosition(player, '0,0');

  await service.close();
  service = await startRoom();
  await Promise.all([reopen(master), player.reload(), reopen(secondMaster), secondPlayer.reload()]);
  await Promise.all([
    waitPosition(master, '0,0'), waitPosition(player, '0,0'),
    waitPosition(secondMaster, '1,1'), waitPosition(secondPlayer, '1,1')
  ]);
  assert.equal(player.url(), playerLink, 'the player keeps the same HTTPS room link after restart');
  await player.locator('[data-visibility-mode="remembered"]').waitFor();
  assert.ok(await player.locator(`[data-poi="${rememberedPoint.q},${rememberedPoint.r}"]`).count(),
    'a remembered point survives service restart and is still drawn');
  assert.equal(await secondPlayer.locator('[data-visibility-mode="remembered"]').count(), 1);
  assert.equal(await master.locator('[data-vtt-view-mode]').count(),0);
  await player.locator('[data-visibility-mode="remembered"]').waitFor();
  assert.equal(secondPlayer.url(), secondPlayerLink, 'the second room keeps its own player link after restart');
  assert.ok(await player.locator('[data-cell]').count() < await master.locator('.map-stage svg polygon[data-hex-key]:not(.candidate)').count(),
    'the player still receives only the authorised projection');

  async function reopen(page) {
    const playing = await tools(page).count() > 0;
    const previousTab = playing ? await vttSelectedTab(page) : undefined;
    await page.reload();
    await vttMapRestored(page).waitFor({state:'attached'});
    if (!playing) return openRoom(page);
    await waitVttResume(page, previousTab);
    await invite(page).waitFor({state:'attached'});
    return page;
  }
  let restoredMaster = await reopen(editor);
  const restoredSecond = await reopen(secondEditor);
  assert.ok(await invite(restoredMaster).getAttribute('href') === playerLink, 'first editor keeps its own invitation');
  assert.ok(await invite(restoredSecond).getAttribute('href') === secondPlayerLink, 'second editor keeps its own invitation');
  await Promise.all([waitPosition(restoredMaster, '0,0'), waitPosition(restoredSecond, '1,1')]);

  await editor.route('**/open', async route => {
    if (route.request().method() === 'POST') {
      await route.fulfill({status: 503, json: {error: 'Room storage unavailable'}});
    } else await route.continue();
  });
  await editor.bringToFront();
  await clickVttEntry(editor, null, {expectFailure:true,newGame:true});
  await editor.getByRole('alert').filter({hasText: /Не удалось подключиться|Unable to connect/}).waitFor();
  await editor.unroute('**/open');
  restoredMaster = await reopen(editor);
  await waitPosition(restoredMaster, '0,0');
  assert.equal(await invite(restoredMaster).getAttribute('href'), playerLink,
    'a failed new game does not detach the existing room after editor reload');
  await waitPosition(player, '0,0');

  const peerContext = await browser.newContext({ignoreHTTPSErrors: true});
  const peer = await peerContext.newPage();
  await peer.goto(playerLink);
  await waitPosition(peer, '0,0');

  await editor.bringToFront();
  await tools(editor).click();
  await openEditorTab(editor,'files');await editor.locator('.export-menu summary').click();
  const [privateDownload] = await Promise.all([
    editor.waitForEvent('download'), editor.getByRole('button', {name: /^(Карта \+ игра \(JSON\)|Map \+ game \(JSON\))$/}).click()
  ]);
  const file = JSON.parse(await buffer(await privateDownload.createReadStream()));
  assert.deepEqual(file.vttMaster.snapshot.position, {q: 0, r: 0});
  assert.equal(Object.hasOwn(file.vttMaster.snapshot, 'proposal'), false, 'the private file contains confirmed state');
  const recovery = file.vttMaster.snapshot.recovery;
  assert.equal(recovery.version, 1);
  assert.match(recovery.mapDigest, /^[0-9a-f]{64}$/);
  assert.ok(Object.keys(recovery.mapMemory.cells).length > 0);
  assert.ok(Object.keys(recovery.mapMemory.areas).length > 0);
  const monasteryIdentity = Object.entries(recovery.pointIdentities).find(([key]) => key.startsWith('poi:poi:1:0,1:'))?.[1];
  assert.ok(monasteryIdentity);
  assert.deepEqual(recovery.fieldPermissions[monasteryIdentity], ['name']);
  assert.ok(!('playerPath' in recovery) && !('masterKey' in recovery));
  assert.ok(!JSON.stringify(recovery).includes('У входа разбита ступень'));

  assert.equal(/^[A-Za-z0-9_-]{32}$/.test(file.vttMaster.masterKey), true);
  const [ordinaryDownload] = await Promise.all([
    editor.waitForEvent('download'), editor.locator('[data-export="map"]').click()
  ]);
  const ordinaryFile = JSON.parse(await buffer(await ordinaryDownload.createReadStream()));
  assert.equal(Object.hasOwn(ordinaryFile, 'vttMaster'), false, 'ordinary map export has no master authority');

  await openRoom(restoredMaster);
  await openHexcrawlTab(restoredMaster,'movement');
  await clickVttNeighbor(restoredMaster, 5);
  await restoredMaster.locator('[data-vtt-proposal="5"]').waitFor();
  await restoredMaster.locator('[data-vtt-confirm]').click();
  await Promise.all([waitPosition(restoredMaster, '0,1'), waitPosition(player, '0,1'), waitPosition(peer, '0,1')]);
  const freshContext = await browser.newContext({ignoreHTTPSErrors: true});
  const imported = await freshContext.newPage();
  await imported.goto(editorOrigin);
  await imported.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await uploadEditorMap(imported, {name: 'master-game.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file))});
  await game(imported).waitFor();
  assert.equal(new URL(imported.url()).origin, editorOrigin);
  await waitPosition(imported, '0,1');
  await imported.locator('[data-vtt-import-notice]').waitFor();
  assert.equal(await invite(imported).getAttribute('href'), playerLink);
  assert.equal(player.url(), playerLink);
  assert.equal(peer.url(), playerLink);
  await waitPosition(restoredSecond, '1,1');

  await mkdir(evidenceDir, {recursive: true});
  await restoredSecond.screenshot({path: join(evidenceDir, 'second-master-after-restart.jpg'), quality: 76});
  await restoredSecond.close();
  await secondPlayer.close();
  await imported.screenshot({path: join(evidenceDir, 'master-after-private-import.jpg'), quality: 80});
  await imported.close();
  const legacyContext = await browser.newContext({ignoreHTTPSErrors:true});
  try {
    // Recreate the first release's saved artwork format using the same map.
    const withoutKeys = items => items.map(({visibilityKey, ...item}) => item);
    const headers = {origin:editorOrigin};
    const open = roomOrigin + '/open';
    const oldRoom = await legacyContext.request.post(open, {headers, data:{...placedArtwork,
      connectedOverview:false,crossingArtworkVersion:4, routes:withoutKeys(initialArtwork.routes), marks:withoutKeys(initialArtwork.marks),
      pois:withoutKeys(initialArtwork.pois)}});
    assert.equal(oldRoom.status(), 200);
    const {masterPath} = await oldRoom.json();
    const masterKey = masterPath.slice('/master#'.length);
    const auth = {...headers, authorization:'Bearer ' + masterKey};
    const saved = await legacyContext.request.get(open, {headers:auth});
    assert.equal(saved.status(), 200);
    const {mapVersion, ...snapshot} = await saved.json();
    const state = async () => (await legacyContext.request.get(roomOrigin + '/state', {headers:auth})).json();
    const before = await state();
    assert.ok(before.pois.length > 0 && before.routes.length > 0);
    assert.ok([...before.pois, ...before.routes].every(item => !item.visibilityKey));
    const proposal = await legacyContext.request.post(roomOrigin + '/state', {headers:auth,
      data:{kind:'propose-route', route:[2], revision:before.revision}});
    assert.equal(proposal.status(), 200);
    const recovered = await legacyContext.newPage();
    await recovered.goto(editorOrigin);
    await recovered.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await uploadEditorMap(recovered, {name:'legacy-master.json', mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({...initialArtwork.save, vttMaster:{version:1, masterKey, snapshot}}))});
    await waitPosition(recovered, '0,1');
    await recovered.locator('[data-vtt-proposal="2"]').waitFor();
    const after = await state();
    assert.equal(after.playerPath, before.playerPath);
    assert.equal(after.mapVersion, mapVersion);
    assert.deepEqual(after.position, before.position);
    assert.equal(after.revision, before.revision + 2, 'one proposal and one artwork upgrade');
    assert.equal(after.pois.length, before.pois.length);
    assert.ok(after.pois.every(point => point.visibilityKey?.startsWith('poi:')));
    assert.ok(after.routes.some(route => route.visibilityKey?.startsWith('road:')));
    assert.ok(after.routes.some(route => route.visibilityKey?.startsWith('river:')));
    await openHexcrawlTab(recovered,'visibility');
    await recovered.locator('[data-vtt-visibility-select]').click();
    const icon = recovered.locator('.emoji-layer > [data-vtt-poi-owner] circle').first();
    await icon.scrollIntoViewIfNeeded();
    const bounds = await icon.boundingBox();
    assert.ok(bounds);
    await recovered.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await recovered.locator('[data-vtt-selection-count]').filter({hasText:/1$/}).waitFor();
    const [shown] = await Promise.all([
      recovered.waitForResponse(response => isState(response) && response.request().method() === 'POST'),
      recovered.locator('[data-vtt-visibility-show]').click()
    ]);
    assert.equal(shown.status(), 200);
    const {targets} = shown.request().postDataJSON();
    assert.equal(targets.length, 1);
    assert.ok(targets[0].startsWith('poi:'));
    assert.equal((await shown.json()).view.visibility[targets[0]], 'current');
    await recovered.screenshot({path:join(evidenceDir, 'legacy-room-selection.jpg'), quality:79});
  } finally {
    await legacyContext.close();
  }
  await restoredMaster.screenshot({path: join(evidenceDir, 'master-after-restart.jpg'), quality: 76});
  await player.screenshot({path: join(evidenceDir, 'player-after-restart.jpg'), quality: 76});

  await testPrivateRecovery();
  await testExpiredFirstReservation();
  await testMapEditRecovery();

  async function testMapEditRecovery() {
    const start = '-1,1';
    const added = '-2,1';
    const mapCell = page => page.locator(`polygon.hex[data-hex-key="${added}"]:not(.candidate)`);
    const guestCell = page => page.locator(`[data-cell="${added}"]`);
    const guestPoi = page => page.locator(`[data-poi="${start}"] image`);
    const masterPoi = page => page.locator(`[data-vtt-poi-owner="poi:1:${start}"] image`);
    const readGuest = page => page.evaluate(async () => {
      const response = await fetch('/state', {headers: {'x-preview-room': location.pathname}});
      if (!response.ok) throw new Error(`Guest room unavailable (${response.status})`);
      return response.json();
    });
    const isEdit = request => new URL(request.url()).pathname === '/open' && request.method() === 'POST' &&
      Number.isSafeInteger(request.postDataJSON()?.editRevision);
    const addMapAndPoi = async page => {
      await page.bringToFront();
      await tools(page).click();await openEditorTab(page,'generation');
      await page.locator(`polygon.hex.candidate[data-hex-key="${added}"]`).dispatchEvent('click');
      await mapCell(page).waitFor({state: 'attached', timeout: 35000});
      await openEditorTab(page,'hexcrawl');await page.locator(`polygon.hex[data-hex-key="${start}"]`).dispatchEvent('click');
      await page.locator(`[data-selected-hex="${start}"]`).waitFor({state:'attached'});
      await openEditorDetail(page,'poi');
      // A generated region can leave this hex empty or give it a point. Use
      // the matching toolbar action, then run the same point selection.
      await page.getByRole('button', {name: /^(Добавить точку интереса|Add point of interest|Редактировать точку интереса|Edit point of interest)$/}).filter({visible:true}).click();
      await page.getByRole('combobox', {name: /^(Выберите точку интереса|Choose a point of interest)$/}).selectOption({index: 1});
      await page.locator('[data-poi-done]').click();
      return masterPoi(page).getAttribute('href');
    };
    const assertProjection = async (guests, link, expectedRevision, icon, proposal) => {
      await Promise.all(guests.map(async guest => {
        await waitPosition(guest, start);
        assert.equal(guest.url(), link);
        const state = await readGuest(guest);
        assert.equal(state.revision, expectedRevision);
        assert.deepEqual(state.position, {q: -1, r: 1});
        assert.equal(state.proposal, proposal);
        assert.equal(state.cells.some(cell => `${cell.q},${cell.r}` === added), icon !== null);
        assert.equal(state.pois.find(poi => `${poi.q},${poi.r}` === start)?.icon ?? null, icon);
        for (const locator of [guestCell(guest), guestPoi(guest)]) {
          await locator.waitFor({state: icon ? 'attached' : 'detached'});
        }
        if (icon) assert.equal(await guestPoi(guest).getAttribute('href'), icon);
      }));
    };

    for (const fault of ['lost-reply', 'lost-request', 'stale-revision', 'second-master-tab',
      'stale-open-master', 'rejected-edit', 'lost-rejection']) {
      const context = await browser.newContext({ignoreHTTPSErrors: true, viewport: {width: 1120, height: 720}});
      const roomEditor = await context.newPage();
      const guests = await Promise.all([playerContext.newPage(), peerContext.newPage()]);
      const continueEdit = Promise.withResolvers();
      let forwardedStatus;
      try {
        const map = structuredClone(fixture);
        map.ui.selectedHex = {q: -1, r: 1};
        await roomEditor.goto(editorOrigin);
        await roomEditor.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
        await uploadEditorMap(roomEditor, {name: 'edit-recovery-map.json',
          mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(map))});
        await roomEditor.locator('[data-selected-hex="-1,1"]').waitFor({state: 'attached'});
        await openRoom(roomEditor);
        const link = await invite(roomEditor).getAttribute('href');
        await Promise.all(guests.map(guest => guest.goto(link)));
        const {revision} = await readGuest(guests[0]);
        await assertProjection(guests, link, revision, null, null);
        if (fault === 'stale-open-master') {
          const second = await context.newPage();
          await second.goto(editorOrigin);
          await vttMapRestored(second).waitFor({state:'attached'});
          await openRoom(second);
          assert.equal(await invite(second).getAttribute('href'), link);
          const nextPoll = second.waitForResponse(async response =>
            isState(response) && response.request().method() === 'GET' && response.ok() &&
            (await response.json()).revision === revision + 1);
          void nextPoll.catch(() => {});

          const icon = await addMapAndPoi(roomEditor);
          assert.ok(icon);
          const submitted = roomEditor.waitForRequest(isEdit);
          await openRoom(roomEditor);
          const sent = await submitted;
          await nextPoll;
          await assertProjection(guests, link, revision + 1, icon, null);
          assert.equal(await mapCell(second).count(), 0, 'polling advances the room view while the editor map stays stale');

          await tools(second).click();
          await openEditorTab(second,'settings');await second.locator('button.rotate-map-button').click();
          await clickVttEntry(second, gameEntry(second), {expectFailure:true});
          const staleAlert = second.getByRole('alert').filter({hasText: /Карта комнаты уже изменилась|The room map changed/});
          await staleAlert.waitFor();
          assert.ok(await staleAlert.isVisible(), 'editing from the stale map must be rejected');
          await second.screenshot({path:join(evidenceDir, 'stale-editor-conflict.jpg'), quality:76});
          await assertProjection(guests, link, revision + 1, icon, null);
          const {authorization} = await sent.allHeaders();
          const staleWrite = await context.request.post(sent.url(), {
            headers: {origin: editorOrigin, authorization},
            data: {...sent.postDataJSON(), editRevision:revision + 1, editId:randomBytes(18).toString('hex')}
          });
          assert.equal(staleWrite.status(), 409);
          assert.equal((await staleWrite.json()).code, 'map-changed');

          await second.getByRole('button', {name: /Загрузить карту комнаты|Load room map/}).click();
          await invite(second).waitFor();
          assert.equal(await invite(second).getAttribute('href'), link);
          await mapCell(second).waitFor({state: 'attached'});
          assert.equal(await masterPoi(second).getAttribute('href'), icon);
          await assertProjection(guests, link, revision + 1, icon, null);

          await tools(second).click();
          await openEditorTab(second,'settings');await second.locator('button.rotate-map-button').click();
          let committed;
          await second.route('**/open', async route => {
            if (!isEdit(route.request())) return route.continue();
            committed = (await route.fetch()).status();
            await route.abort();
          });
          const lost = second.waitForEvent('requestfailed', {predicate:isEdit});
          await openEditorTab(second,'hexcrawl');await gameEntry(second).click();
          await lost;
          assert.equal(committed, 200);
          await assertProjection(guests, link, revision + 2, icon, null);
          for (const guest of guests) assert.equal((await readGuest(guest)).rotated, true);
          await roomEditor.getByRole('button', {name: /Загрузить карту комнаты|Load room map/}).click();
          await invite(roomEditor).waitFor();
          assert.equal(await invite(roomEditor).getAttribute('href'), link);
          assert.equal(await masterPoi(roomEditor).getAttribute('href'), icon);
          await assertProjection(guests, link, revision + 2, icon, null);
          await roomEditor.screenshot({path:join(evidenceDir, 'confirmed-map-restored.jpg'), quality:76});
          continue;
        }

        const icon = await addMapAndPoi(roomEditor);
        assert.ok(icon);

        if (fault === 'rejected-edit' || fault === 'lost-rejection') {
          let recovered;
          await roomEditor.route('**/open', route => {
            const request = route.request();
            if (isEdit(request)) {
              return fault === 'rejected-edit' ? route.fulfill({status:400,
                headers:{'access-control-allow-origin':editorOrigin}, json:{error:'Invalid map'}}) : route.abort();
            }
            if (request.method() === 'POST' && request.postDataJSON()?.resolveEdit) {
              recovered = request.postDataJSON();
            }
            return route.continue();
          });
          await clickVttEntry(roomEditor, gameEntry(roomEditor), {expectFailure:true});
          const failure = roomEditor.getByRole('alert').filter({hasText: fault === 'rejected-edit'
            ? /Сервис отклонил правку карты|The service rejected the map edit/
            : /Не удалось подтвердить изменение|Could not confirm the change/});
          await failure.waitFor();
          await assertProjection(guests, link, revision, null, null);
          if (fault === 'rejected-edit') {
            await roomEditor.getByRole('button', {name: /Загрузить карту комнаты|Load room map/}).click();
            await invite(roomEditor).waitFor();
          } else {
            await reopen(roomEditor);
            assert.deepEqual(Object.keys(recovered ?? {}), ['resolveEdit'], 'recovery does not resend the rejected map');
            assert.ok(Buffer.byteLength(JSON.stringify(recovered)) < 128);
          }
          assert.equal(await invite(roomEditor).getAttribute('href'), link);
          await waitPosition(roomEditor, start);
          assert.equal(await mapCell(roomEditor).count(), 0);
          await assertProjection(guests, link, revision + (fault === 'lost-rejection' ? 1 : 0), null, null);
          continue;
        }

        await roomEditor.route('**/open', async route => {
          const request = route.request();
          if (!isEdit(request)) {
            // Make the first reconciliation impossible after the server commits.
            if (fault === 'lost-reply' && forwardedStatus === 200) return route.abort();
            return route.continue();
          }
          if (fault === 'lost-request') return route.abort();
          if (fault === 'stale-revision' || fault === 'second-master-tab') {
            await continueEdit.promise;
            return route.continue();
          }
          const response = await route.fetch();
          forwardedStatus = response.status();
          return route.abort();
        });
        const editResult = fault === 'stale-revision' || fault === 'second-master-tab'
          ? roomEditor.waitForResponse(response => isEdit(response.request()))
          : roomEditor.waitForEvent('requestfailed', {predicate: isEdit});
        const submitted = roomEditor.waitForRequest(isEdit);
        void editResult.catch(() => {});
        void submitted.catch(() => {});
        // The test releases the deliberately held edit after observing this request.
        await openEditorTab(roomEditor,'hexcrawl');await gameEntry(roomEditor).click();
        const request = await submitted;
        assert.equal(request.postDataJSON().editRevision, revision);
        if (fault === 'stale-revision') {
          const [proposal] = await Promise.all([
            guests[0].waitForResponse(response => isState(response) && response.request().method() === 'POST'),
            clickVttNeighbor(guests[0], 0)
          ]);
          assert.equal(proposal.status(), 200);
          const {view} = await proposal.json();
          assert.equal(view.revision, revision + 1);
          continueEdit.resolve();
        }
        if (fault === 'second-master-tab') {
          const second = await context.newPage();
          await second.goto(editorOrigin);
          await second.waitForFunction(async () => (await navigator.locks.query()).pending.length > 0);
          await assertProjection(guests, link, revision, null, null);
          continueEdit.resolve();
          assert.equal((await editResult).status(), 200);
          await vttMapRestored(second).waitFor({state:'attached'});
          await openRoom(second);
          await waitPosition(second, start);
          assert.equal(await invite(second).getAttribute('href'), link);
          assert.equal(await masterPoi(second).getAttribute('href'), icon);
          await assertProjection(guests, link, revision + 1, icon, null);
          continue;
        }
        const result = await editResult;
        if (fault === 'stale-revision') assert.equal(result.status(), 409);
        await openEditorTab(roomEditor,'hexcrawl');
        await gameEntry(roomEditor).and(roomEditor.locator('button:enabled')).waitFor();
        if (fault === 'lost-reply') assert.equal(forwardedStatus, 200);
        const proposal = fault === 'stale-revision' ? 0 : null;
        const observedRevision = fault === 'lost-request' ? revision : revision + 1;
        await assertProjection(guests, link, observedRevision, fault === 'lost-reply' ? icon : null, proposal);
        if (fault === 'lost-reply') {
          await roomEditor.reload();
          await vttMapRestored(roomEditor).waitFor({state:'attached'});
          assert.equal(await tools(roomEditor).count(),0,'refresh keeps the unresolved edit in the editor');
          await openEditorTab(roomEditor,'hexcrawl');await gameEntry(roomEditor).click();
          await roomEditor.getByText(/Показано последнее сохранённое положение|Showing the last saved position/).waitFor();
          await waitPosition(roomEditor, start);
          assert.equal(await invite(roomEditor).count(), 0);
          assert.equal(await mapCell(roomEditor).count(), 0);
          assert.equal(await roomEditor.locator('[data-vtt-confirm]:enabled').count(), 0,
            'saved position is read-only until the room reconnects');
          await roomEditor.unroute('**/open');
          await roomEditor.locator('.vtt-game-controls').getByRole('button', {name: /Повторить подключение|Retry connection/}).click();
        } else {
          await roomEditor.unroute('**/open');
          await reopen(roomEditor);
        }
        await waitPosition(roomEditor, start);
        await invite(roomEditor).waitFor();
        assert.equal(await invite(roomEditor).getAttribute('href'), link);
        if (fault === 'lost-reply') {
          await mapCell(roomEditor).waitFor({state: 'attached'});
          assert.equal(await masterPoi(roomEditor).getAttribute('href'), icon);
        } else {
          assert.equal(await mapCell(roomEditor).count(), 0);
          assert.equal(await masterPoi(roomEditor).count(), 0);
          if (fault === 'lost-request') {
            // Replay the original bytes as a request delayed until after recovery.
            const {authorization} = await request.allHeaders();
            const delayed = await context.request.post(request.url(), {
              headers: {origin: editorOrigin, authorization, 'content-type': 'application/json'},
              data: request.postDataBuffer()
            });
            assert.equal(delayed.status(), 409, 'the prior revision no longer accepts the delayed edit');
          }
          await assertProjection(guests, link, revision + 1, null, proposal);
          assert.equal(await addMapAndPoi(roomEditor), icon);
          await openRoom(roomEditor);
          await mapCell(roomEditor).waitFor({state: 'attached'});
          assert.equal(await masterPoi(roomEditor).getAttribute('href'), icon);
        }
        await waitPosition(roomEditor, start);
        assert.equal(await invite(roomEditor).getAttribute('href'), link);
        await assertProjection(guests, link, revision + (fault === 'lost-reply' ? 1 : 2), icon, proposal);
      } finally {
        continueEdit.resolve();
        await Promise.all([context.close(), ...guests.map(guest => guest.close())]);
      }
    }
  }

  async function testPrivateRecovery() {
    const upload = (page, name, save) => uploadEditorMap(page, {
      name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save))
    });
    const unavailable = route => route.fulfill({status: 503, json: {error: 'Room storage unavailable'}});
    const readLiveDocument = url => url.pathname === '/open' && url.searchParams.get('document') === '1';
    const pendingMessage = page => page.getByText(/Живая комната недоступна|The live room is unavailable/);

    const importEditor = await freshContext.newPage();
    await importEditor.goto(editorOrigin);
    await importEditor.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await importEditor.route(readLiveDocument, unavailable);
    await upload(importEditor, 'private-game.json', file);
    await pendingMessage(importEditor).waitFor();
    const [copy] = await Promise.all([
      importEditor.waitForEvent('popup'),
      importEditor.evaluate(() => { window.open('about:blank', '_blank'); })
    ]);
    await copy.route(readLiveDocument, unavailable);
    await copy.goto(editorOrigin);
    await pendingMessage(copy).waitFor();
    await upload(copy, 'ordinary-map.json', ordinaryFile);
    await copy.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await pendingMessage(copy).waitFor({state: 'hidden'});
    await copy.close();
    await importEditor.reload();
    await pendingMessage(importEditor).waitFor();
    await importEditor.unroute(readLiveDocument, unavailable);
    await importEditor.getByRole('button', {name: /Повторить подключение|Reconnect/}).click();
    await waitPosition(importEditor, '0,1');
    assert.equal(await invite(importEditor).getAttribute('href'), playerLink,
      'editing the copied tab leaves the pending private import available in the original');
    await importEditor.close();

    const nextEditor = await freshContext.newPage();
    await nextEditor.goto(editorOrigin);
    await openVttNewGameControl(nextEditor);
    await nextEditor.route('**/open', route => route.request().method() === 'HEAD' ? unavailable(route) : route.continue());
    const stagedRoom = await openRoom(nextEditor, null, {newGame:true});
    assert.notEqual(await invite(stagedRoom).getAttribute('href'), playerLink);
    await tools(nextEditor).click();
    await upload(nextEditor, 'chosen-game.json', file);
    await waitPosition(nextEditor, '0,1');
    assert.equal(await invite(nextEditor).getAttribute('href'), playerLink);
    await nextEditor.close();

    const resumedEditor = await freshContext.newPage();
    await resumedEditor.goto(editorOrigin);
    await vttMapRestored(resumedEditor).waitFor({state:'attached'});
    const resumedRoom = await openRoom(resumedEditor);
    await waitPosition(resumedRoom, '0,1');
    assert.equal(await invite(resumedRoom).getAttribute('href'), playerLink,
      'the next fresh editor follows the explicitly imported game');
    await tools(resumedRoom).click();

    // The editor can lose confirmation while a later explicit game goes live.
    const anotherMap = JSON.parse(await readFile(new URL('../fixtures/engraved-classic-map.json', import.meta.url), 'utf8'));
    anotherMap.ui.selectedHex = {q: -3, r: 5};
    await upload(resumedEditor, 'another-map.json', anotherMap);
    await resumedEditor.locator('[data-selected-hex="-3,5"]').waitFor({state: 'attached'});
    await freshContext.route('**/activate', unavailable);
    const [reserved] = await Promise.all([
      resumedEditor.waitForResponse(response => new URL(response.url()).pathname === '/open' &&
        response.request().method() === 'POST' && response.ok()),
      clickVttEntry(resumedEditor, resumedEditor.getByRole('button', {name: /^(Гекскроул|Hexcrawl|В игру|Play)$/}), {expectFailure:true})
    ]);
    await resumedEditor.getByText(/Не удалось подключиться|Unable to connect/).waitFor();
    const abandonedKey = (await reserved.json()).masterPath.split('#')[1];
    assert.ok(abandonedKey);
    await resumedEditor.close();
    await freshContext.unroute('**/activate', unavailable);

    const recoveringEditor = await freshContext.newPage();
    const failConfirmation = route => route.request().method() === 'HEAD'
      ? unavailable(route) : route.continue();
    await recoveringEditor.route('**/open', failConfirmation);
    await recoveringEditor.goto(editorOrigin);
    await recoveringEditor.getByText(/Не удалось проверить комнату|Unable to check the room/).waitFor();
    await recoveringEditor.unroute('**/open', failConfirmation);
    const failRecovery = route => {
      if (route.request().method() === 'POST') return unavailable(route);
      if (route.request().method() === 'HEAD' && route.request().headers().authorization === 'Bearer ' + abandonedKey) {
        return route.fulfill({status: 404, headers: {'access-control-allow-origin': editorOrigin}});
      }
      return route.continue();
    };
    const retry = recoveringEditor.getByRole('button', {name: /^(Гекскроул|Hexcrawl|В игру|Play)$/});
    await recoveringEditor.route('**/open', failRecovery);
    await clickVttEntry(recoveringEditor, retry, {expectFailure:true});
    await recoveringEditor.getByText(/Не удалось подключиться|Unable to connect/).waitFor();
    await recoveringEditor.unroute('**/open', failRecovery);
    await recoveringEditor.route('**/open', failConfirmation);
    const explicitRoom = await openRoom(recoveringEditor, null, {newGame:true});
    await waitPosition(explicitRoom, '-3,5');
    const explicitLink = await invite(explicitRoom).getAttribute('href');
    assert.notEqual(explicitLink, playerLink);
    await tools(explicitRoom).click();
    await openEditorTab(recoveringEditor,'hexcrawl');
    await retry.and(recoveringEditor.locator('button:enabled')).waitFor();
    await recoveringEditor.unroute('**/open', failConfirmation);
    const retryRoom = await openRoom(recoveringEditor, retry);
    assert.equal(await invite(retryRoom).getAttribute('href'), explicitLink,
      'ordinary recovery in the earlier tab keeps the later explicitly activated game');
    await waitPosition(retryRoom, '-3,5');
    await recoveringEditor.close();
  }

  async function testExpiredFirstReservation() {
    const context = await browser.newContext({ignoreHTTPSErrors: true});
    const initial = await context.newPage();
    const start = page => page.getByRole('button', {name: /^(Гекскроул|Hexcrawl|В игру|Play)$/});
    const startResponse = page => page.waitForResponse(response =>
      new URL(response.url()).pathname === '/open' && response.request().method() === 'POST' && response.ok());
    try {
      await initial.goto(editorOrigin);
      await initial.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
      await uploadEditorMap(initial, {name: 'unlinked-map.json',
        mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ordinaryFile))});
      await context.route('**/activate', route => route.fulfill({status: 503}));
      const [reservation] = await Promise.all([startResponse(initial), clickVttEntry(initial, start(initial), {expectFailure:true})]);
      await initial.getByText(/Не удалось подключиться|Unable to connect/).waitFor();
      const expiredRoom = (await reservation.json()).masterPath;
      assert.ok(expiredRoom);
      await initial.close();
      await context.unroute('**/activate');
      // Simulate the service reporting this unactivated reservation expired.
      let expiryChecks = 0;
      await context.route('**/open', route => {
        if (route.request().method() !== 'HEAD') return route.continue();
        expiryChecks += 1;
        return route.fulfill({status: 404, headers: {'access-control-allow-origin': editorOrigin}});
      });
      const recovered = await context.newPage();
      await recovered.goto(editorOrigin);
      await vttMapRestored(recovered).waitFor({state:'attached'});
      await recovered.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
      await recovered.close();
      const reopened = await context.newPage();
      await reopened.goto(editorOrigin);
      await vttMapRestored(reopened).waitFor({state:'attached'});
      await reopened.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
      assert.equal(expiryChecks, 1, 'later tabs recover the map without retrying the expired reservation');
      await context.unroute('**/open');
      const [reservationAfterExpiry] = await Promise.all([startResponse(reopened), openRoom(reopened)]);
      await waitPosition(reopened, '0,1');
      assert.notEqual((await reservationAfterExpiry.json()).masterPath, expiredRoom);
    } finally {
      await context.close();
    }
  }

  const invalidContext = await browser.newContext({ignoreHTTPSErrors: true});
  const invalid = await invalidContext.newPage();
  await invalid.goto(editorOrigin);
  await invalid.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  const currentMap = {...ordinaryFile, ui:{...ordinaryFile.ui, selectedHex:{q:0,r:0}}};
  const invalidBackup = {...file, vttMaster:{...file.vttMaster, masterKey:randomBytes(24).toString('base64url')}};
  await uploadEditorMap(invalid, {name:'current-map.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(currentMap))});
  await invalid.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
  await uploadEditorMap(invalid, {name:'unavailable-room.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(invalidBackup))});
  await invalid.getByRole('alert').filter({hasText:/Не удалось загрузить резерв игры|The game backup could not be loaded/}).waitFor();
  assert.equal(new URL(invalid.url()).origin, editorOrigin);
  await invalid.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});

  await invalidContext.close();

  const replacementMap = JSON.parse(await readFile(new URL('../fixtures/engraved-classic-map.json', import.meta.url), 'utf8'));
  replacementMap.ui.selectedHex = {q: -3, r: 5};
  let releaseOpen;
  const waitForImport = new Promise(resolveImport => { releaseOpen = resolveImport; });
  let markServerReply;
  const serverReply = new Promise(resolveReply => { markServerReply = resolveReply; });
  await editor.route('**/open', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    try {
      const response = await route.fetch();
      markServerReply({status: response.status()});
      await waitForImport;
      await route.fulfill({response});
    } catch (error) {
      markServerReply({error});
      await route.abort();
    }
  });
  await editor.bringToFront();
  const cancellation = editor.waitForResponse(response =>
    new URL(response.url()).pathname === '/open' && response.request().method() === 'DELETE');
  // Keep the launch in flight until the import supersedes it.
  await clickVttNewGame(editor);
  try {
    const reply = await serverReply;
    assert.equal(reply.status, 200, reply.error?.message);
    await tools(editor).click();
    await uploadEditorMap(editor, {name: 'another-map.json',
      mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(replacementMap))});
    await editor.locator('[data-selected-hex="-3,5"]').waitFor({state: 'attached'});
  } finally {
    releaseOpen();
  }
  assert.equal((await cancellation).status(), 204, 'the aborted launch reservation is released');
  await editor.locator('[data-selected-hex="-3,5"]').waitFor({state: 'attached'});
  await editor.unroute('**/open');
  await editor.reload();
  await editor.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  assert.equal(await vttMapRestored(editor).count(), 0,
    'a delayed new game does not put the replaced map back into the editor recovery cache');
  assert.equal(await editor.getByRole('button', {name: /^(Новая игра|New game)$/}).count(), 0);
  await Promise.all([waitPosition(player, '0,1'), waitPosition(peer, '0,1')]);
  assert.equal(player.url(), playerLink);
  assert.equal(peer.url(), playerLink);
  for (const policy of ['replace-all', 'keep-newer']) {
    const keep = policy === 'keep-newer';
    const restoreContext = await browser.newContext({ignoreHTTPSErrors:true,
      ...(keep && {viewport:{width:390,height:844}, isMobile:true, hasTouch:true})});
    const guestContext = await browser.newContext({ignoreHTTPSErrors:true});
    try {
      const open = roomOrigin + '/open';
      const headers = {origin:editorOrigin};
      const created = await restoreContext.request.post(open, {headers, data:placedArtwork});
      assert.equal(created.status(), 200);
      const {masterPath} = await created.json();
      const masterKey = masterPath.slice('/master#'.length);
      const auth = {...headers, authorization:'Bearer ' + masterKey};
      const get = async path => (await restoreContext.request.get(roomOrigin + path, {headers:auth})).json();
      const backup = await get('/open?backup=1');
      const before = await get('/state');
      const updatedMap = structuredClone(initialArtwork.save);
      updatedMap.map.gmNotesByHexKey['0,1'] = 'Запись сделана после снимка';
      updatedMap.map.gmNotesByHexKey['0,0'] = 'Новая запись на соседнем гексе';
      const edit = await restoreContext.request.post(open, {headers:auth, data:{...placedArtwork, save:updatedMap,
        resume:true, editRevision:before.revision, editBase:before.mapVersion, editId:'a'.repeat(36)}});
      assert.equal(edit.status(), 200);
      const changeTurn = async (kind, revision) => {
        const response = await restoreContext.request.post(roomOrigin + '/state', {headers:auth,
          data:{kind, revision, ...(kind === 'propose-route' && {route:[2]})}});
        assert.equal(response.status(), 200);
        return (await response.json()).view;
      };
      const afterEdit = await get('/state');
      const proposal = await changeTurn('propose-route', afterEdit.revision);
      const live = await changeTurn('confirm', proposal.revision);
      assert.deepEqual(live.position, {q:0,r:0});

      const originalLink = before.playerUrl ?? new URL(before.playerPath, playerOrigin).href;
      const guest = await guestContext.newPage();
      await guest.goto(originalLink);
      await waitPosition(guest, '0,0');
      const restore = await restoreContext.newPage();
      await restore.goto(editorOrigin);
      await restore.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
      const importBackup = () => uploadEditorMap(restore, {
        name:'older-master.json', mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify({...initialArtwork.save, vttMaster:{version:1,masterKey,snapshot:backup}}))
      });
      await importBackup();
      await waitPosition(restore, '0,0');
      const choice = restore.locator('[data-vtt-backup-choice]');
      const confirm = restore.locator('[data-vtt-restore-confirm]');
      await choice.waitFor();
      assert.equal(await confirm.isDisabled(), true, 'opening an old file requires a choice');
      assert.equal((await get('/state')).revision, live.revision, 'opening alone does not change the live room');
      if (!keep) {
        await restore.locator('[data-vtt-restore-cancel]').click();
        await choice.waitFor({state:'detached'});
        assert.equal((await get('/state')).revision, live.revision, 'cancel does not update the room');
        await tools(restore).click();
        await importBackup();
        await choice.waitFor();
        await changeTurn('propose-route', live.revision);
        await choice.getByRole('radio', {name:/Восстановить всё из JSON|Restore everything from JSON/}).check();
        await confirm.click();
        await restore.locator('[data-vtt-restore-message]').filter({hasText:/Комната обновилась|The room changed/}).waitFor();
        assert.equal(await confirm.isDisabled(), true, 'a concurrent update requires choosing again');
        await waitPosition(guest, '0,0');
      }
      await choice.getByRole('radio', {name:keep ? /Сохранить более новые записи|Keep newer notes/ :
        /Восстановить всё из JSON|Restore everything from JSON/}).check();
      await restore.screenshot({path:join(evidenceDir, keep ? 'master-restore-mobile.jpg' : 'master-restore-desktop.jpg'), quality:82});
      await confirm.click();
      await choice.waitFor({state:'detached'});
      await Promise.all([waitPosition(restore, '0,1'), waitPosition(guest, '0,1')]);
      const actual = await get('/open?document=1');
      assert.equal(actual.snapshot.revision, live.revision + (keep ? 1 : 2));
      assert.equal(actual.save.map.gmNotesByHexKey['0,1'],
        keep ? updatedMap.map.gmNotesByHexKey['0,1'] : initialArtwork.save.map.gmNotesByHexKey['0,1']);
      assert.equal(actual.save.map.gmNotesByHexKey['0,0'],
        keep ? updatedMap.map.gmNotesByHexKey['0,0'] : initialArtwork.save.map.gmNotesByHexKey['0,0']);
      assert.equal(await invite(restore).getAttribute('href'), originalLink);
      const after = await changeTurn('propose-route', actual.snapshot.revision);
      await changeTurn('confirm', after.revision);
      await Promise.all([waitPosition(restore, '0,0'), waitPosition(guest, '0,0')]);
    } finally {
      await Promise.all([restoreContext.close(),guestContext.close()]);
    }
  }

  const identityMaster = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:1120,height:720}});
  const identityGuest = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:700,height:700}});
  try {
    const roomEditor = await identityMaster.newPage();
    const roomGuest = await identityGuest.newPage();
    const map = structuredClone(fixture);
    const owner = 'poi:1:0,1';
    delete map.map.editorNames[owner];
    await roomEditor.goto(editorOrigin);
    await roomEditor.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await uploadEditorMap(roomEditor, {name:'replacement-map.json',
      mimeType:'application/json', buffer:Buffer.from(JSON.stringify(map))});
    await roomEditor.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    const roomCreated = roomEditor.waitForResponse(r => new URL(r.url()).pathname === '/open' && r.request().method() === 'POST');
    await openRoom(roomEditor);
    const {masterPath} = await (await roomCreated).json();
    const authorization = 'Bearer ' + masterPath.slice('/master#'.length);
    const headers = {origin:editorOrigin, authorization};
    const state = async () => (await identityMaster.request.get(roomOrigin+'/state', {headers})).json();
    const point = view => view.pois.find(p => p.visibilityKey?.startsWith('poi:' + owner + ':'));
    const action = async body => {
      const {revision} = await state();
      const response = await identityMaster.request.post(roomOrigin+'/state', {headers,data:{...body,revision}});
      assert.equal(response.status(),200,await response.text());
    };
    const oldPoint = point(await state());
    await action({kind:'set-object-visibility', targets:[oldPoint.visibilityKey], visibility:'show'});
    await action({kind:'set-poi-fields', noteId:oldPoint.noteId, fields:['description'], open:true});
    const link = await invite(roomEditor).getAttribute('href');
    await roomGuest.goto(link);
    await roomGuest.locator('[data-vtt-note-id="' + oldPoint.noteId + '"]').click();
    const note = roomGuest.locator('#personal-note');
    await note.fill('Запись о прежнем монастыре');
    const oldRevision = (await state()).revision;
    // The setup calls the room API directly. Wait for the master's own poll so
    // the replacement tests point identity, without racing the room revision.
    await roomEditor.waitForResponse(async response =>
      response.url() === roomOrigin + '/state' && response.request().method() === 'GET' &&
      response.ok() && (await response.json()).revision === oldRevision);

    await roomEditor.bringToFront();
    await tools(roomEditor).click();
    await openEditorTab(roomEditor,'hexcrawl');
    await roomEditor.locator('polygon.hex[data-hex-key="0,1"]').dispatchEvent('click');
    await roomEditor.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await openEditorDetail(roomEditor,'poi');
    const editPoint = roomEditor.getByRole('button', {name:/^(Редактировать точку интереса|Edit point of interest)$/});
    const type = roomEditor.getByRole('combobox', {name:/^(Выберите точку интереса|Choose a point of interest)$/});
    await editPoint.click();
    const previousType = await type.inputValue();
    assert.ok(previousType);
    await type.selectOption('');
    await roomEditor.locator('[data-vtt-poi-owner="' + owner + '"]').waitFor({state:'detached'});
    await openEditorDetail(roomEditor,'poi');
    await roomEditor.getByRole('button', {name:/^(Добавить точку интереса|Add point of interest)$/}).click();
    await type.selectOption(previousType);
    await roomEditor.locator('[data-vtt-poi-owner="' + owner + '"]').waitFor({state:'attached'});
    await roomEditor.locator('[data-poi-done]').click();
    assert.equal((await state()).revision, oldRevision, 'both editor actions occurred before one room sync');
    const synced = roomEditor.waitForRequest(r => new URL(r.url()).pathname === '/open' && r.method() === 'POST' &&
      Number.isSafeInteger(r.postDataJSON()?.editRevision));
    await openRoom(roomEditor);
    const edit = (await synced).postDataJSON();
    assert.equal(edit.editRevision, oldRevision);
    assert.match(edit.save.map.vttPoiSourceIds[owner], /^[0-9a-f-]{36}$/);
    const updated = await state();
    const newPoint = point(updated);
    assert.equal(updated.revision, oldRevision + 1);
    assert.equal(newPoint.visibilityKey, oldPoint.visibilityKey);
    assert.notEqual(newPoint.noteId, oldPoint.noteId);
    assert.equal(newPoint.openFields, undefined);
    await action({kind:'set-object-visibility', targets:[newPoint.visibilityKey], visibility:'show'});
    await roomGuest.locator('[data-vtt-note-id="' + newPoint.noteId + '"]').click();
    assert.equal(await note.inputValue(), '');
    assert.equal(await roomGuest.locator('#point-description').textContent(), '');
    assert.equal(await invite(roomEditor).getAttribute('href'), link);
    await mkdir(evidenceDir, {recursive:true});
    await roomGuest.screenshot({path:join(evidenceDir,'replacement-point-guest.jpg'),quality:80});
  } finally {
    await Promise.all([identityMaster.close(), identityGuest.close()]);
  }

  const heroTransfer = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:390,height:812}, isMobile:true});
  try {
    const mobileMaster = await heroTransfer.newPage();
    await mobileMaster.goto(editorOrigin);
    await mobileMaster.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await uploadEditorMap(mobileMaster, {name:'hero-campaign.json', mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(fixture))});
    await mobileMaster.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    const created = mobileMaster.waitForResponse(response =>
      new URL(response.url()).pathname === '/open' && response.request().method() === 'POST');
    await openRoom(mobileMaster);
    const opened = await (await created).json();
    const headers = {authorization:'Bearer ' + opened.masterPath.slice('/master#'.length)};
    const readMaster = async () => (await heroTransfer.request.get(roomOrigin + '/state', {headers})).json();
    const heroes = mobileMaster.locator('[data-vtt-section="heroes"]');
    await heroes.locator(':scope > summary').click();
    const addHero = heroes.getByRole('button', {name:/^(Добавить героя|Add hero)$/});
    const saveHero = heroes.getByRole('button', {name:/^(Сохранить героя|Save hero)$/});
    const heroName = heroes.getByRole('textbox', {name:/^(Имя|Name)$/});
    const heroDescription = heroes.getByRole('textbox', {name:/^(Описание|Description)$/});
    for (const [name, description] of [['Мира','Следопыт'],['Рен','Проводник']]) {
      await addHero.click();
      await heroName.fill(name);
      await heroDescription.fill(description);
      await saveHero.click();
      await heroes.getByRole('button',{name,exact:true}).waitFor();
    }
    await heroes.getByRole('button',{name:'Мира',exact:true}).click();
    await heroDescription.fill('Следопыт\nМост выше по реке');
    await saveHero.click();
    await heroDescription.waitFor({state:'detached'});
    const original = (await readMaster()).heroCards;
    assert.equal(original[0].description,'Следопыт\nМост выше по реке');
    assert.equal(original.length,2);
    for (const card of original) assert.match(card.avatarId,/^hero-(?:0[1-9]|[1-3][0-9]|40)$/);

    const files = mobileMaster.locator('[data-vtt-section="files"]');
    await selectSettingsPage(mobileMaster,'files');
    await files.getByRole('checkbox',{name:'Мира',exact:true}).check();
    await files.getByRole('checkbox',{name:'Рен',exact:true}).check();
    const download = mobileMaster.waitForEvent('download');
    await files.getByRole('button',{name:/^(Выгрузить карточки|Export hero cards)$/}).click();
    const bytes = await readFile(await (await download).path());
    const packageData = JSON.parse(bytes);
    assert.deepEqual(packageData,{schema:'hexcrawl-hero-cards',version:1,cards:original.map(({name,description,avatarId}) => ({name,description,avatarId}))});
    await mkdir(evidenceDir,{recursive:true});
    await mobileMaster.screenshot({path:join(evidenceDir,'hero-cards-mobile.jpg'),quality:82,fullPage:true});
    const importInput = files.locator('input[type=file]');
    await importInput.setInputFiles({name:'invalid.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({...packageData,cards:[...packageData.cards,{name:'',description:'Bad'}]}))});
    await files.getByRole('alert').waitFor();
    assert.deepEqual((await readMaster()).heroCards,original);
    await selectSettingsPage(mobileMaster,'games');
    const oldLink = await invite(mobileMaster).getAttribute('href');
    const playerPath = new URL(oldLink).pathname;
    const playerResponse = await playerContext.request.get(playerOrigin + '/state',{headers:{'x-preview-room':playerPath}});
    assert.ok(playerResponse.ok());
    const playerView = await playerResponse.json();
    assert.equal(playerView.heroCards,undefined);
    assert.equal(JSON.stringify(playerView).includes(original[0].id),false);
    await reopen(mobileMaster);
    assert.equal(await invite(mobileMaster).getAttribute('href'),oldLink);
    await heroes.locator(':scope > summary').waitFor();
    await heroes.locator(':scope > summary').click();
    await heroes.getByRole('button',{name:'Мира',exact:true}).click();
    assert.equal(await heroDescription.inputValue(),original[0].description);

    const destination = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:1120,height:720}});
    try {
      const target = await destination.newPage();
      await target.goto(editorOrigin);
      await target.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
      await uploadEditorMap(target, {name:'other-hero-campaign.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(fixture))});
      await target.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
      await openRoom(target);
      const targetFiles = target.locator('[data-vtt-section="files"]');
      await selectSettingsPage(target,'files');
      const applied = target.waitForResponse(response => new URL(response.url()).pathname === '/state' &&
        response.request().method() === 'POST' && response.request().postDataJSON()?.kind === 'import-heroes');
      await targetFiles.locator('input[type=file]').setInputFiles({name:'hexcrawl-heroes.json',mimeType:'application/json',buffer:bytes});
      const {view} = await (await applied).json();
      assert.deepEqual(view.heroCards.map(({name,description,avatarId}) => ({name,description,avatarId})), packageData.cards);
      assert.ok(view.heroCards.every(card => !original.some(source => source.id === card.id)));
      assert.deepEqual((await readMaster()).heroCards,original);
      await targetFiles.getByRole('checkbox',{name:'Мира'}).check();
      await targetFiles.getByRole('checkbox',{name:'Рен'}).check();
      await target.screenshot({path:join(evidenceDir,'hero-card-batch-import.jpg'),quality:82});
    } finally {
      await destination.close();
    }
    const assignments = heroes.locator('details');
    await assignments.locator('summary').click();
    const addPlayer = assignments.getByRole('button',{name:/Добавить игрока|Add player/});
    const playerName = assignments.getByRole('textbox',{name:/Имя игрока|Player name/});
    const playerChoice = assignments.getByRole('combobox');
    const issue = assignments.getByRole('button',{name:/Выдать личную ссылку|Issue personal link/});
    const link = assignments.getByRole('textbox',{name:/Личная ссылка игрока|Personal player link/});
    const addParticipant = async name => {
      await playerName.fill(name);
      await addPlayer.click();
      await playerChoice.getByRole('option',{name,exact:true}).waitFor({state:'attached'});
      return playerChoice.getByRole('option',{name,exact:true}).getAttribute('value');
    };
    await addHero.click();
    await heroName.fill('Тор');
    await heroDescription.fill('Смотритель');
    await saveHero.click();
    await heroes.getByRole('button',{name:'Тор',exact:true}).waitFor();

    const alenaId = await addParticipant('Алёна');
    await assignments.getByRole('checkbox',{name:'Мира',exact:true}).check();
    await assignments.getByRole('checkbox',{name:'Рен',exact:true}).check();
    await issue.click();
    const alenaLink = await link.inputValue();
    const borisId = await addParticipant('Борис');
    await assignments.getByRole('checkbox',{name:'Тор',exact:true}).check();
    await issue.click();
    const borisLink = await link.inputValue();

    const alenaDevice = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:390,height:812}, isMobile:true});
    const otherDevice = await browser.newContext({ignoreHTTPSErrors:true});
    const borisDevice = await browser.newContext({ignoreHTTPSErrors:true});
    try {
      const alena = await alenaDevice.newPage();
      const other = await otherDevice.newPage();
      const boris = await borisDevice.newPage();
      await Promise.all([alena.goto(alenaLink), other.goto(oldLink), boris.goto(borisLink)]);
      const heroesOf = page => page.locator('#player-heroes');
      const mira = page => heroesOf(page).getByRole('button',{name:'Мира',exact:true});
      const ren = page => heroesOf(page).getByRole('button',{name:'Рен',exact:true});
      await mira(alena).waitFor();
      await ren(alena).waitFor();
      await heroesOf(boris).getByRole('button',{name:'Тор',exact:true}).waitFor();
      assert.equal(await heroesOf(alena).getByRole('button',{name:'Тор',exact:true}).count(),0);
      assert.equal(await mira(boris).count(),0);
      assert.equal(new URL(alena.url()).hash,'');
      await heroesOf(other).locator(':scope > summary').click();
      assert.equal(await mira(other).count(),0);

      await mira(alena).click();
      await alena.locator('#assigned-hero-description').fill('Дозор до рассвета');
      const saved = alena.waitForResponse(response => new URL(response.url()).searchParams.get('view') === 'heroes' &&
        response.request().method() === 'POST' && response.ok());
      await alena.getByRole('button',{name:'Сохранить героя'}).click();
      await saved;
      assert.equal((await readMaster()).heroCards.find(card => card.name === 'Мира').description,'Дозор до рассвета');
      const downloaded = alena.waitForEvent('download');
      await alena.getByRole('button',{name:'Сохранить JSON доступа'}).click();
      const accessBytes = await readFile(await (await downloaded).path());
      const accessData = JSON.parse(accessBytes);
      assert.deepEqual(Object.keys(accessData).sort(),['path','schema','token','version']);
      assert.equal(accessData.path,playerPath);
      await alena.goto(oldLink);
      await mira(alena).waitFor();
      await mira(alena).click();
      assert.equal(await alena.locator('#assigned-hero-description').inputValue(),'Дозор до рассвета');
      await other.locator('#hero-access-file').setInputFiles({name:'card-package.json',mimeType:'application/json',buffer:bytes});
      await other.getByText('Выберите JSON доступа к героям этой комнаты.').waitFor();
      await other.locator('#hero-access-file').setInputFiles({name:'access.json',mimeType:'application/json',buffer:accessBytes});
      await mira(other).waitFor();
      await ren(other).waitFor();
      await alena.screenshot({path:join(evidenceDir,'assigned-heroes-mobile.jpg'),quality:82,fullPage:true});

      await ren(alena).click();
      await alena.locator('#assigned-hero-description').fill('Несохранённый черновик');
      await playerChoice.selectOption(borisId);
      let releasePoll, signalPoll;
      const held = new Promise(resolve => {releasePoll = resolve;});
      const waiting = new Promise(resolve => {signalPoll = resolve;});
      const pauseMasterPoll = async route => {
        if (route.request().method() !== 'GET') return route.continue();
        signalPoll();
        await held;
        // The editor can cancel its outstanding poll while the check is paused.
        await route.continue().catch(error => {
          if (!/already handled|closed/i.test(error.message)) throw error;
        });
      };
      await mobileMaster.route('**/state',pauseMasterPoll);
      try {
        await waiting;
        await mira(other).click();
        await other.locator('#assigned-hero-description').fill('Стража у моста');
        const editOtherHero = other.waitForResponse(response =>
          new URL(response.url()).searchParams.get('view') === 'heroes' &&
          response.request().method() === 'POST' && response.ok());
        await other.getByRole('button',{name:'Сохранить героя'}).click();
        await editOtherHero;
        const applied = mobileMaster.waitForResponse(response =>
          response.request().postDataJSON()?.kind === 'assign-hero');
        await assignments.getByRole('checkbox',{name:/^Рен/}).check();
        assert.equal((await applied).status(),200,'an unrelated card edit cannot invalidate a master assignment');
      } finally {
        releasePoll();
        await mobileMaster.unroute('**/state',pauseMasterPoll);
      }
      await ren(boris).waitFor();
      await ren(alena).waitFor({state:'detached'});
      await alena.locator('#assigned-hero-form').waitFor({state:'hidden'});
      assert.equal((await readMaster()).heroCards.find(card => card.name === 'Рен').description,'Проводник');
      await playerChoice.selectOption(alenaId);
      await assignments.getByRole('button',{name:/Отозвать доступ|Revoke access/}).click();
      await mira(alena).waitFor({state:'detached'});
      await mira(other).waitFor({state:'detached'});
      assert.match(await alena.locator('#hero-player-status').textContent(),/Доступ к героям недействителен/);
      await invite(mobileMaster).waitFor();
      const current = await readMaster();
      assert.equal(JSON.stringify(current).includes(accessData.token),false);
      assert.equal(current.heroPlayers.find(player => player.id === alenaId).hasAccess,false);
      assert.equal(current.heroAssignments[original[1].id],borisId);
      await issue.click();
      const renewedLink = await link.inputValue();
      assert.notEqual(renewedLink,alenaLink);
      const timeOrigin = await alena.evaluate(() => performance.timeOrigin);
      await alena.goto(renewedLink);
      await mira(alena).waitFor();
      assert.equal(await alena.evaluate(() => performance.timeOrigin),timeOrigin,'the renewed link applies in the open room document');
      assert.equal(new URL(alena.url()).hash,'');
      assert.equal(await ren(alena).count(),0);

      await mira(alena).click();
      const description = alena.locator('#assigned-hero-description');
      await description.fill('Черновик прежней формы');
      const currentToken = new URLSearchParams(new URL(renewedLink).hash.slice(1)).get('hero-access');
      const heroState = /\/state\?view=heroes$/;
      const discardOldPoll = route => {
        const request = route.request();
        return request.method() === 'GET' && request.headers()['x-vtt-hero-access'] === currentToken
          ? route.abort() : route.continue();
      };
      await alena.route(heroState, discardOldPoll);
      try {
        await assignments.getByRole('button',{name:/Заменить личную ссылку|Replace personal link/}).click();
        const replacement = await link.inputValue();
        assert.notEqual(replacement,renewedLink);
        await alena.goto(replacement);
        await alena.locator('#assigned-hero-form').waitFor({state:'hidden'});
        assert.equal(await alena.evaluate(() => performance.timeOrigin),timeOrigin);
        await mira(alena).click();
        assert.equal(await description.inputValue(),'Стража у моста');
        await description.fill('Запись после замены ссылки');
        const savedAgain = alena.waitForResponse(response => heroState.test(response.url()) &&
          response.request().method() === 'POST');
        await alena.getByRole('button',{name:'Сохранить героя'}).click();
        assert.equal((await savedAgain).status(),200);
        assert.equal((await readMaster()).heroCards.find(card => card.name === 'Мира').description,
          'Запись после замены ссылки');
      } finally {
        await alena.unroute(heroState, discardOldPoll);
      }

      // A rejected edit fetches the latest assignment. Hold that fetch while
      // the master replaces the link and the same player tab accepts it.
      const obsoleteToken = new URLSearchParams(new URL(await link.inputValue()).hash.slice(1)).get('hero-access');
      let conflicted = false;
      let resumeRefresh;
      const holdRefresh = new Promise(resolve => {resumeRefresh = resolve;});
      const isObsoleteRefresh = request => conflicted && heroState.test(request.url()) && request.method() === 'GET' &&
        request.headers()['x-vtt-hero-access'] === obsoleteToken;
      const delayConflictRefresh = async route => {
        const request = route.request();
        if (request.headers()['x-vtt-hero-access'] === obsoleteToken && request.method() === 'POST') {
          conflicted = true;
          await route.fulfill({status:409, json:{code:'card-changed'}});
          return;
        }
        if (isObsoleteRefresh(request)) await holdRefresh;
        await route.continue();
      };
      await alena.route(heroState, delayConflictRefresh);
      try {
        await mira(alena).click();
        await description.fill('Устаревшая правка перед заменой');
        const oldRequest = alena.waitForRequest(isObsoleteRefresh);
        await alena.getByRole('button',{name:'Сохранить героя'}).click();
        await oldRequest;
        await assignments.getByRole('button',{name:/Заменить личную ссылку|Replace personal link/}).click();
        await alena.goto(await link.inputValue());
        await alena.locator('#assigned-hero-form').waitFor({state:'hidden'});
        const staleResponse = alena.waitForResponse(response => isObsoleteRefresh(response.request()));
        resumeRefresh();
        assert.equal((await (await staleResponse).json()).authorized,false);
        await alena.waitForFunction(() => !document.getElementById('save-assigned-hero').disabled);
        assert.equal(await mira(alena).count(),1,'the old conflict refresh must preserve the new access');
        await alena.reload();
        await mira(alena).waitFor();
        await mira(alena).click();
        assert.equal(await description.inputValue(),'Запись после замены ссылки');
      } finally {
        resumeRefresh();
        await alena.unroute(heroState, delayConflictRefresh);
      }
    } finally {
      await Promise.all([alenaDevice.close(), otherDevice.close(), borisDevice.close()]);
    }

    const setRoomState = async action => {
      const current = await readMaster();
      const response = await heroTransfer.request.post(roomOrigin + '/state', {
        headers, data:{...action, revision:current.revision}
      });
      assert.equal(response.status(),200);
      return (await response.json()).view;
    };
    const savedCalendar = {mode:'date-time', date:{year:327,month:12,day:7}, time:'16:45', parts:['date','time']};
    await setRoomState({kind:'set-calendar', calendar:savedCalendar});
    await setRoomState({kind:'set-time-effect', operation:'add', name:'Свет в резерве', amount:1, unit:'hours'});

    const source = await readMaster();
    assert.equal(source.calendar.time,savedCalendar.time);
    assert.equal(source.timedEffects[0].name,'Свет в резерве');
    const sourceInvite = await invite(mobileMaster).getAttribute('href');
    const priorToken = invitation => new URLSearchParams(new URL(invitation).hash.slice(1)).get('hero-access');
    const oldPersonalToken = priorToken(await link.inputValue());
    const upload = file => uploadEditorMap(mobileMaster, {
      name:'private-campaign.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(file))
    });
    await tools(mobileMaster).click();
    await openEditorTab(mobileMaster,'files');await mobileMaster.locator('.export-menu summary').click();
    const [backupDownload] = await Promise.all([mobileMaster.waitForEvent('download'),
      mobileMaster.getByRole('button',{name:/^(Карта \+ игра \(JSON\)|Map \+ game \(JSON\))$/}).click()]);
    const backupFile = JSON.parse(await buffer(await backupDownload.createReadStream()));
    const backupHeroes = backupFile.vttMaster.snapshot.recovery.heroes;
    assert.deepEqual(backupHeroes.cards, source.heroCards);
    assert.deepEqual(backupHeroes.assignments, source.heroAssignments);
    assert.deepEqual(backupHeroes.players, source.heroPlayers.map(({id,name}) => ({id,name})));
    assert.equal(JSON.stringify(backupHeroes).includes(oldPersonalToken), false);

    const invalidBackup = structuredClone(backupFile);
    invalidBackup.vttMaster.snapshot.recovery.heroes.cards[0].name = 'Недопустимая правка';
    await upload(invalidBackup);
    const rejectedBackup = /^(Не удалось загрузить резерв игры\. Текущая игра сохранена\.|The game backup could not be loaded\. Your current game is intact\.)$/;
    await mobileMaster.getByRole('alert').filter({hasText:rejectedBackup}).waitFor();
    await openRoom(mobileMaster, gameEntry(mobileMaster), {acknowledgedAlert:rejectedBackup});
    assert.equal(await invite(mobileMaster).getAttribute('href'), sourceInvite);
    assert.deepEqual(await readMaster(), source);

    // Stop and reload the test service with only this synthetic room removed.
    await tools(mobileMaster).click();
    await service.close();
    const storage = JSON.parse(await readFile(storagePath,'utf8'));
    assert.equal(storage.version,2);
    const sourceKey = headers.authorization.slice('Bearer '.length);
    const otherRooms = storage.rooms.filter(room => room.masterKey !== sourceKey);
    assert.equal(otherRooms.length,storage.rooms.length - 1);
    await writeFile(storagePath,JSON.stringify({...storage,rooms:otherRooms}));
    service = await startRoom();

    const reopening = mobileMaster.waitForResponse(response =>
      new URL(response.url()).searchParams.get('recover') === '1' && response.request().method() === 'POST');
    await upload(backupFile);
    const {masterPath,snapshot} = await (await reopening).json();
    assert.notEqual(masterPath, opened.masterPath);
    assert.deepEqual(snapshot.position,source.position);
    await invite(mobileMaster).waitFor();
    const newInvite = await invite(mobileMaster).getAttribute('href');
    assert.notEqual(newInvite,sourceInvite);
    const newHeaders = {authorization:'Bearer ' + masterPath.slice('/master#'.length)};
    const recovered = await (await heroTransfer.request.get(roomOrigin + '/state',{headers:newHeaders})).json();
    assert.deepEqual(recovered.heroCards,source.heroCards);
    assert.deepEqual(recovered.heroAssignments,source.heroAssignments);
    assert.deepEqual(recovered.calendar,source.calendar);
    assert.deepEqual(recovered.timedEffects,source.timedEffects);
    assert.deepEqual(recovered.heroPlayers,source.heroPlayers.map(player => ({...player,hasAccess:false})));
    assert.equal((await heroTransfer.request.get(roomOrigin + '/state',{headers})).status(),404);

    const viewByToken = async access => {
      const response = await heroTransfer.request.get(playerOrigin + '/state?view=heroes', {
        headers:{'x-preview-room':new URL(newInvite).pathname,'x-vtt-hero-access':access}
      });
      assert.equal(response.status(),200);
      return response.json();
    };
    assert.deepEqual((await viewByToken(oldPersonalToken)).cards, []);
    assert.equal((await viewByToken(oldPersonalToken)).authorized,false);

    await openEditorTab(mobileMaster,'characters');
    const ownerSection = mobileMaster.locator('[data-vtt-section="heroes"]');
    await ownerSection.waitFor();
    if (await ownerSection.getAttribute('open') === null) await ownerSection.locator(':scope > summary').click();
    if (await assignments.getAttribute('open') === null) await assignments.locator('summary').click();
    for (const id of [alenaId,borisId]) {
      await playerChoice.selectOption(id);
      await issue.click();
      const personal = await link.inputValue();
      assert.equal(new URL(personal).pathname,new URL(newInvite).pathname);
      const view = await viewByToken(priorToken(personal));
      assert.equal(view.authorized,true);
      assert.deepEqual(view.cards,source.heroCards.filter(card => source.heroAssignments[card.id] === id));
    }
    await mkdir(evidenceDir,{recursive:true});
    await assignments.locator('summary').click();
    await mobileMaster.screenshot({path:join(evidenceDir,'private-backup-restored-heroes-mobile.jpg'),quality:85});
  } finally {
    await heroTransfer.close();
  }

  await verifyGameTime({browser, editorOrigin, fixture, openRoom, invite, waitPosition});
  await verifyCalendarInitialization({browser, editorOrigin, fixture, gameEntry});
  const result = {mode: 'production-https', editorOrigin: true, separateMasterAndPlayerOrigins: true,
    productionEntry: true, confirmedMove: true, roomRestart: true, samePlayerLink: true,
    authorisedProjectionAfterRestart: true, publicBundleSecretFree: true, isolatedRooms: true,
    sameMapEditorRecovery: true, linkedEditorTabsIsolated: true, privateMasterFileReopened: true,
    guestCameraOnWideAndNarrowScreens: true, legacyPrivateImportUpgradesObjectSelection: true,
    failedNewGameKeepsExistingRoom: true,
    delayedNewGameKeepsImportedEditorIndependent: true,
    delayedNewGameReservationReleased: true,
    copiedTabPreservesPendingPrivateImport: true, freshEditorFollowsExplicitImport: true,
    explicitGameOutranksEarlierFailedRecovery: true,
    firstExpiredReservationKeepsMapAcrossTabs: true,
    lostEditReplyRestoresCommittedMap: true, lostEditRequestKeepsConfirmedMap: true,
    competingProposalSurvivesRejectedEdit: true, secondEditorWaitsForActiveEdit: true,
    staleEditorCannotOverwriteMap: true, rejectedEditKeepsRoomAccessible: true, lostRejectionUsesCompactRecovery: true,
    pendingEditOfflineReadOnly: true, olderSavePreservesLatestTurn: true,
    restoreBothMasterPolicies: true, restoreCancellationAndRevisionConflict: true,
    sameSlotReplacementHasNewIdentity: true, originalInvitationForTwoPlayers: true, invalidSaveKeepsMap: true, masterHeroCardsAndPortableBundle:true, personalHeroLinkCacheAndJson:true, heroReassignmentAndRevocation:true, heroAccessIndependentOfCardRevision:true, reissuedLinkInSameTab:true, accessSwitchClosesPreviousForm:true, staleConflictRefreshKeepsNewAccess:true, privateBackupRestoresHeroAssignments:true, rejectedBackupPreservesGame:true,
    lostRoomBackupRestoresCalendarAndEffects:true,
    hiddenCalendarEffectExpiryAndPlayerVisibility: true, explicitCalendarInitializationAndMinuteInput: true,
    calendarWheelDatesSynchronizeWithTypedValues:true, compactEffectsListAndWidgetWidths:true, immediateDateAndWeatherBeforeParty:true, editEffectsKeepsAccessAndExpiry:true, effectScrollPreservedAfterCancel:true, from: '0,1', to: '0,0'};
  await writeFile(join(evidenceDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} finally {
  await browser?.close().catch(() => {});
  await Promise.all([close(editorServer), close(roomProxy), close(playerProxy), service?.close()]);
  await rm(temporary, {recursive: true, force: true});
}
