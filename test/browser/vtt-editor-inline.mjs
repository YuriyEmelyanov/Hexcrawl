import {openEditorDetail, openEditorTab, uploadEditorMap} from './editor-tabs.mjs';
import {chooseVttStart, clickVttEntry, waitVttResume, vttSelectedTab, vttMapRestored} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {startEditorPreview} from '../../scripts/vtt-preview/editor.mjs';
const externalUrl = process.env.VTT_EDITOR_TEST_ORIGIN;
const preview = externalUrl ? undefined : await startEditorPreview({playerPort: 0});
const editorUrl = externalUrl ?? preview.editorUrl;
const evidence = process.env.VTT_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, {recursive: true});
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const options = {ignoreHTTPSErrors: Boolean(externalUrl), locale: 'ru-RU', viewport: {width: 390, height: 844}};
const editor = await browser.newPage(options);
const faults = [];
editor.on('pageerror', error => faults.push(error.message));
try {
  const save = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  save.ui.selectedHex = {q:-1,r:1};
  await editor.goto(editorUrl);
  await editor.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await uploadEditorMap(editor, {name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
  await editor.locator('[data-selected-hex="-1,1"]').waitFor({state:'attached'});
  const launch = editor.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/});
  const inUpperRight = async button => {
    const bounds = await button.boundingBox();
    assert.ok(bounds && bounds.y < 55 && bounds.x + bounds.width / 2 > 195, `mode control is in the upper-right on a phone: ${JSON.stringify(bounds)}`);
  };
  await inUpperRight(launch);
  const originalUrl = editor.url();
  await editor.evaluate(()=>{window.heldMap = document.querySelector('.map-viewport .map-stage > svg');});
  await launch.click();
  const invite = editor.getByRole('link',{name:/Ссылка игроков|Player link/});
  await invite.waitFor();
  const link = await invite.getAttribute('href');
  assert.ok(await editor.locator('[data-vtt-start-confirm]').isEnabled(), 'opening a new game offers current selection immediately');
  assert.equal(await editor.locator('[data-vtt-position]').textContent(), '—');
  assert.equal(await editor.locator('[data-vtt-party]').count(), 0);
  assert.equal(await editor.locator('[data-vtt-movement]:enabled').count(), 0);
  assert.ok(await editor.locator('[data-vtt-visibility-select]').isEnabled());
  const guests = [await browser.newPage(options), await browser.newPage(options)];
  for (const guest of guests) {
    await guest.goto(link);
    await guest.waitForFunction(() => document.querySelector('#position')?.value === '—');
    assert.equal(await guest.locator('[data-party]').count(), 0);
    assert.ok(await guest.locator('#movement').isDisabled());
  }
  await editor.locator('[data-vtt-visibility-select]').click();
  await editor.locator('polygon.hex[data-hex-key="4,-2"]').click();
  await editor.locator('[data-vtt-visibility-show]').click();
  const guestView = () => guests[0].evaluate(async () =>
    (await fetch('/state', {headers:{'x-preview-room':location.pathname}})).json());
  let unplacedView = await guestView();
  assert.equal(unplacedView.position, null);
  assert.ok(unplacedView.cells.length > 0 && unplacedView.cells.every(({q,r}) => q === 4 && r === -2));
  await editor.locator('[data-vtt-visibility-select]').click();
  assert.equal(await editor.locator('[data-vtt-view-mode]').count(),0,'connected overview has a single automatic visibility mode');
  assert.ok(await editor.locator('[data-vtt-visibility-dock-toggle]').isVisible());

  if (evidence) {
    await editor.screenshot({path:join(evidence, 'mobile.jpg'), quality:85});
    await editor.setViewportSize({width:1120, height:720});
    await editor.screenshot({path:join(evidence, 'desktop.jpg'), quality:85});
    await editor.setViewportSize(options.viewport);
  }
  await editor.getByRole('button',{name:/Создание карты|Map tools|К редактору|Map editor/}).click();
  await openEditorTab(editor,'files');await editor.locator('details.export-menu summary').click();
  const [unplacedBackup] = await Promise.all([
    editor.waitForEvent('download'),
    editor.getByRole('button',{name:/Карта \+ игра \(JSON\)|Map \+ game \(JSON\)/}).click()
  ]);
  const backupPage = await browser.newPage(options);
  await backupPage.goto(editorUrl);
  await backupPage.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await uploadEditorMap(backupPage, await unplacedBackup.path());
  await backupPage.locator('[data-vtt-start-confirm]').waitFor();
  assert.equal(await backupPage.locator('[data-vtt-position]').textContent(), '—');
  assert.equal(await backupPage.getByRole('link',{name:/Ссылка игроков|Player link/}).getAttribute('href'), link);
  await backupPage.close();
  await editor.reload();
  await vttMapRestored(editor).waitFor({state:'attached'});
  assert.equal(await editor.locator('[data-vtt-map-edit]').count(),0,'refresh after switching to editor keeps the editor');
  await launch.click();
  await invite.waitFor();
  assert.equal(await invite.getAttribute('href'), link);
  assert.equal(await editor.locator('[data-vtt-position]').textContent(), '—');
  unplacedView = await guestView();
  assert.equal(unplacedView.visibilityMode, 'remembered');
  assert.ok(unplacedView.cells.some(({q,r}) => q === 4 && r === -2));
  assert.equal(await editor.locator('[data-vtt-view-mode]').count(),0);
  await editor.evaluate(()=>{window.heldMap = document.querySelector('.map-viewport .map-stage > svg');});
  await editor.locator('[data-vtt-start-confirm]').waitFor();
  assert.ok(await editor.locator('[data-vtt-start-confirm]').isEnabled(), 'prior editor selection is the candidate');
  assert.equal(await editor.locator('[data-vtt-start-cancel]').count(),0);
  assert.equal(await invite.getAttribute('href'), link);
  await chooseVttStart(editor);
  await editor.locator('[data-vtt-party="-1,1"]').waitFor({state:'attached'});
  assert.equal(await invite.getAttribute('href'), link);
  assert.equal(editor.url(),originalUrl);
  assert.ok(await editor.evaluate(()=>window.heldMap === document.querySelector('.map-viewport .map-stage > svg')));
  for (const guest of guests) await guest.waitForFunction(() => document.querySelector('#position')?.value === '-1,1');
  if (evidence) await editor.screenshot({path: join(evidence, 'play.jpg'), quality: 80});
  const mapTools = editor.getByRole('button',{name:/Создание карты|Map tools|К редактору|Map editor/});
  await inUpperRight(mapTools);
  assert.equal(await editor.locator('.vtt-game-controls [data-vtt-map-edit]').count(), 0);
  await mapTools.click();
  assert.ok(await editor.locator('[data-vtt-party="-1,1"]').isVisible());
  const state=async()=>guests[0].evaluate(async()=> (await fetch('/state',{headers:{'x-preview-room':location.pathname}})).json());
  const before=await state();
  const count=await editor.locator('.hex[data-hex-key]:not(.candidate)').count();
  await editor.locator('polygon.hex.candidate').first().dispatchEvent('click');
  await editor.waitForFunction(n=>document.querySelectorAll('.hex[data-hex-key]:not(.candidate)').length > n,count,{timeout:35000});
  await editor.locator('polygon.hex[data-hex-key="-1,1"]').dispatchEvent('click');
  await editor.locator('[data-poi-done]').click();
  await openEditorDetail(editor, 'poi');
  await editor.getByRole('button', {name:/^(Добавить точку интереса|Add point of interest|Редактировать точку интереса|Edit point of interest)$/}).filter({visible:true}).click();
  await editor.getByRole('combobox', {name: /Выберите точку интереса|Choose a point/, exact: true}).selectOption({index: 1});
  await editor.locator('[data-poi-done]').click();
  if (evidence) await editor.screenshot({path: join(evidence, 'edit.jpg'), quality: 80});
  await clickVttEntry(editor, launch);
  await invite.waitFor();
  assert.equal(await invite.getAttribute('href'),link);
  const after=await state();
  assert.ok(after.revision>before.revision);
  assert.ok(after.pois.length>before.pois.length);
  await guests[0].waitForFunction(count => document.querySelectorAll('[data-poi]').length === count, after.pois.length);
  const applied = guests[0].waitForResponse(response => new URL(response.url()).pathname === '/state' && response.request().method() === 'POST');
  await clickVttNeighbor(guests[0], 0);
  assert.equal((await applied).status(), 200);
  await editor.getByRole('button',{name:/Подтвердить ход|Confirm move/}).click();
  await editor.locator('[data-vtt-party="0,1"]').waitFor({state:'attached'});
  const arrival=await state();
  const relativeArrival=arrival.position.q+','+arrival.position.r;
  for(const guest of guests) await guest.waitForFunction(position=>document.querySelector('#position')?.value===position,relativeArrival);
  assert.equal(editor.url(),originalUrl);
  const committedCount = await editor.locator('.hex[data-hex-key]:not(.candidate)').count();
  const playTab = await vttSelectedTab(editor);
  await editor.reload();
  await waitVttResume(editor, playTab);
  await editor.locator('[data-vtt-party="0,1"]').waitFor({state: 'attached'});
  assert.equal(await invite.getAttribute('href'), link);
  assert.equal(await editor.locator('.hex[data-hex-key]:not(.candidate)').count(), committedCount);

  await editor.getByRole('button', {name: /Создание карты|Map tools|К редактору|Map editor/}).click();
  await openEditorTab(editor,'files');await editor.locator('details.export-menu summary').click();
  const [contents] = await Promise.all([
    editor.waitForEvent('download'),
    editor.getByRole('button', {name: /Карта \+ игра \(JSON\)|Map \+ game \(JSON\)/}).click()
  ]);
  const restored = await browser.newPage(options);
  await restored.goto(editorUrl);
  await restored.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await uploadEditorMap(restored, await contents.path());
  await restored.locator('[data-vtt-party="0,1"]').waitFor({state: 'attached'});
  assert.equal(restored.url(), originalUrl);
  assert.equal(await restored.getByRole('link', {name: /Ссылка игроков|Player link/}).getAttribute('href'), link);
  assert.deepEqual(faults, []);

  // Use the original room and invite after editor and master-JSON recovery.
  const target = restored.locator('polygon.hex[data-hex-key="4,-2"]').first();
  const chooseDestination = async () => {
    await restored.locator('[data-vtt-relocate]').click();
    await target.click();
    await restored.locator('[data-vtt-relocation-target="4,-2"]').waitFor({state:'attached'});
  };
  await chooseDestination();
  await restored.locator('[data-vtt-relocate-cancel]').click();
  assert.deepEqual((await state()).position, arrival.position);
  await chooseDestination();
  await restored.locator('[data-vtt-relocate-confirm]').click();
  await restored.locator('[data-vtt-party="4,-2"]').waitFor({state:'attached'});
  const destination=await state();
  const relativeDestination=destination.position.q+','+destination.position.r;
  for (const guest of guests) await guest.waitForFunction(position => document.querySelector('#position')?.value === position,relativeDestination);
  assert.equal(await restored.locator('[data-vtt-view-mode]').count(),0);
  // The host can explicitly pin a known hex across disconnected fragments;
  // the guest still receives only the current projection, not the master origin.
  const projectedPrevious={q:destination.position.q-4,r:destination.position.r+3};
  await restored.locator('[data-vtt-visibility-dock-toggle]').click();
  await restored.locator('[data-vtt-visibility-layer="hex"]').click();
  await restored.locator('polygon.hex[data-hex-key="0,1"]').click();
  await restored.locator('[data-vtt-selected="hex:0,1"]').waitFor({state:'attached'});
  await restored.locator('[data-vtt-visibility-pin]').click();
  await guests[0].locator(`[data-cell="${projectedPrevious.q},${projectedPrevious.r}"]`).waitFor();
  assert.ok((await state()).cells.some(cell=>cell.q===projectedPrevious.q&&cell.r===projectedPrevious.r));
  assert.equal(await restored.getByRole('link', {name: /Ссылка игроков|Player link/}).getAttribute('href'), link);
  const restoredTab = await vttSelectedTab(restored);
  await restored.reload();
  await waitVttResume(restored, restoredTab);
  await restored.locator('[data-vtt-party="4,-2"]').waitFor({state:'attached'});
  if (evidence) await restored.screenshot({path: join(evidence, 'relocation.jpg'), quality: 82});
  console.log('Classic mobile: explicit start, two guests, move, cache and private JSON restoration, distant master relocation, single connected visibility mode, and explicit hex pin.');
} finally {await browser.close();await preview?.close();}
