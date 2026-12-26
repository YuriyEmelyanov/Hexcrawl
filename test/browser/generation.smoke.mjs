import {openEditorSetting,openEditorTab} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {isSmallLakeLossConfirmation} from './small-lake-confirmations.mjs';
import {createGenerationState} from '../../src/worldRandom.ts';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { createGenerationHarness } from '../helpers/generation-harness.mjs';
import { validateRiverNetwork } from '../../src/riverModel/core.ts';
const geometry = createGenerationHarness().geometry;
function assertRiverTermini(save) {
  const m = save.map;
  const built = geometry.buildRegionRiverNetwork(m.rivers, [], m.regions, m.candidateHexes, new Map(Object.entries(m.terrainByHexKey)), true);
  assert.deepEqual(Array.from(built.issues), []);
  const checked = validateRiverNetwork(built.network);
  assert.equal(checked.valid, true, JSON.stringify(checked.issues));
}

// Run against the production build, not instrumented source.
const draft = process.env.HEXCRAWL_ONE_MILE_DRAFT === '1';
const server = spawn(process.execPath, [fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url)), 'preview', ...(draft ? ['--outDir','dist-one-mile-draft'] : []), '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  cwd: new URL('../../', import.meta.url), stdio: ['ignore', 'pipe', 'inherit']
});
let browser;
try {
  await new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => reject(new Error(`Preview did not start within 10 seconds: ${output}`)), 10000);
    server.stdout.on('data', data => {
      output += String(data);
      if (stripVTControlCharacters(output).includes('Local:')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    server.on('error', reject);
    server.on('exit', code => reject(new Error(`Preview exited: ${code}`)));
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  // These independent startup diagnostics need a fresh context, not a second
  // renderer alongside the long, memory-intensive map/history exercise below.
  for (const query of ['?generationDebug=1', '?profile=1']) {
    const probe = await browser.newPage();
    const logs = [], probeErrors = [];
    probe.on('console', msg => logs.push({ type: msg.type(), text: msg.text() }));
    probe.on('pageerror', error => probeErrors.push(error.message));
    probe.on('crash', () => probeErrors.push('Diagnostic page crashed'));
    try {
      await probe.route(/mc\.yandex/, route => route.abort());
      await probe.goto(`http://127.0.0.1:4173/${query}`);
      await probe.locator('[data-editor-startup][aria-busy=false]').waitFor();
      await openEditorTab(probe, 'generation');
      await openEditorSetting(probe, '.world-seed-control input', async field => {
        await field.fill('42'); await field.press('Tab');
        assert.equal(await field.inputValue(), '42');
      });
      await probe.locator('.gen-params select').nth(0).selectOption('locality');
      await openEditorTab(probe, 'generation');
      await probe.locator('.gen-params select').nth(2).selectOption('mainland');
      const start = probe.locator('polygon.hex.candidate[data-hex-key="0,0"]');
      await start.waitFor({state:'visible'});
      assert.equal(await probe.locator('polygon.hex.candidate').count(), 1);
      const profileOutput = query.includes('profile') ? Promise.all([
        probe.waitForEvent('console', { predicate: msg => msg.text().includes('[PROFILE]') }),
        probe.waitForEvent('console', { predicate: msg => msg.type() === 'table' })
      ]) : undefined;
      if (profileOutput) await Promise.all([profileOutput, start.dispatchEvent('click')]);
      else await start.dispatchEvent('click');
      await probe.locator('polygon.hex:is(.region,.center)').first().waitFor({state:'visible'});
      assert.equal(await probe.locator('[data-editor-startup]').count(), 0);
      assert.deepEqual(probeErrors, []);
      if (profileOutput) {
        assert.ok(!logs.some(log => log.text.includes('Biome selected')));
      } else {
        assert.ok(logs.some(log => log.type === 'log' && log.text.includes('Biome selected')));
        assert.ok(!logs.some(log => log.text.includes('[PROFILE]')));
      }
    } catch (error) {
      console.error(JSON.stringify({ diagnosticQuery:query, probeErrors, logs, url:probe.url() }));
      throw error;
    } finally { await probe.close(); }
  }
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await page.route(/mc\.yandex/, route => route.abort());
  const errors = [];
  const diagnostic = [];
  const verboseLogs = [];
  page.on('console', msg => { if (msg.type() === 'log') verboseLogs.push(msg.text()); });
  page.on('console', msg => { if (msg.type() === 'error') diagnostic.push(msg.text()); });
  page.on('pageerror', error => errors.push(error.message));
  const dialogMessages = [];
  page.on('dialog',async d=>{
    dialogMessages.push(d.message());
    const riverWarning=/Будет восстановлено исходное состояние рек|Original river state will be restored|Будет восстановлена вода и берег|The checkpoint water and shore/;
    if(!riverWarning.test(d.message())&&isSmallLakeLossConfirmation(d)){await d.accept();return;}
    assert.match(d.message(),riverWarning);
    await d.accept();
  });
  await page.addInitScript(() => {
    window.__smokeEvents = [];
    for (const type of ['pointerdown', 'pointerup', 'click']) document.addEventListener(type, event => {
      const target = event.target;
      window.__smokeEvents.push({ type, tag: target.tagName, text: target.textContent?.slice(0, 60), download: target.download });
      window.__smokeEvents = window.__smokeEvents.slice(-20);
    }, true);
    let seed = 42;
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  });
  await page.goto('http://127.0.0.1:4173/');
  assert.equal(await page.locator('html').getAttribute('lang'),'en','A fresh page starts in English');
  assert.equal(await page.getByRole('button', { name: 'Undo', exact: true }).count(), 0, 'Unused startup commands are hidden');
  await setWorkspaceLanguage(page,'ru');
  await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('42');await field.press('Tab');});
  assert.equal(await page.getByRole('region', { name: 'Генератор названий' }).count(), 0);
  assert.equal(await page.locator('.info-block--debug').count(), 0, 'Ordinary import/generation must not depend on service diagnostics');
  const selectSize = async () => {await openEditorTab(page,'generation');return page.locator('.gen-params select').nth(0).selectOption('locality');};
  const selectCoast = async mode => {await openEditorTab(page,'generation');return page.locator('.gen-params select').nth(2).selectOption(mode);};
  // Chromium throttles rapid download bursts. Keep real exports below that
  // limit; each click must still produce a download and valid saved map.
  let lastDownloadAt = 0;
  async function snapshot(target = page) {
    const pause = 200 - (Date.now() - lastDownloadAt);
    if (pause > 0) await new Promise(resolve => setTimeout(resolve, pause));
    const prior = await target.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');
    await openEditorTab(target,'files');
    const menu=target.locator('details.export-menu');
    if (await menu.getAttribute('open') === null) await menu.locator('summary').click();
    let download;
    try {
      [download] = await Promise.all([
        target.waitForEvent('download'),
        target.locator('[data-export="map"]').click()
      ]);
    } catch (error) {
      console.error(JSON.stringify({ errors, diagnostic, events: await target.evaluate(() => window.__smokeEvents) }));
      throw error;
    }
    lastDownloadAt = Date.now();
    const data=JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    if(prior)await openEditorTab(target,prior);return data;
  }
  const stable = data => { const {savedAt,...document}=data; return document; };
  async function addRegion() {
    await openEditorTab(page,'generation');
    const before = await page.locator('details.export-menu').count() ? await snapshot() : null;
    const candidates = page.locator('polygon.hex.candidate');
    const attempts = await candidates.count();
    for (let index = 0; index < attempts; index++) {
      await candidates.nth(index).dispatchEvent('click');
      const after = await snapshot();
      assert.equal(errors.length, 0, errors.join('\n'));
      if (after.map.regions.length === (before?.map.regions.length ?? 0) + 1) {
        assert.equal(await page.getByRole('alert').count(), 0);
        assertRiverTermini(after);
        return after;
      }
      assert.ok(before, 'the initial region must be generated');
      assert.match(await page.getByRole('alert').innerText(), /Не удалось разместить корректные истоки и устья рек/);
      assert.deepEqual(stable(after), stable(before), 'constraint rejection must preserve the map and counters');
    }
    assert.fail(`No region could be added at any of ${attempts} candidate hexes`);
  }
  let clicks = 0;
  let current;
  const completed = [];
  for (const mode of ['coast', 'auto', 'mainland']) {
    if (current) await page.getByRole('button', { name: 'Сбросить карту', exact: true }).click();
    if(mode==='mainland'){
      // Fixed expansion that also exercises lake loss in the experimental build.
      await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('1257875020');await field.press('Tab');});
    }
    await selectSize();
    for (let i = 0; i < 6; i++) {
      // Coast may close an island completely. There is no candidate to click then.
      if (i > 0 && current.map.candidateHexes.length === 0) break;
      await selectCoast(i === 0 ? 'mainland' : mode);
      current = await addRegion();
      clicks++;
      assert.equal(current.map.regions.length, i + 1, `${mode}: click ${i + 1}`);
      assertRiverTermini(current);
      assert.equal(current.map.toponyms.model, 'germanic');
      for (const region of current.map.regions) {
        const name = current.map.toponyms.names[`region:${region.id}`];
        assert.ok(name?.en && name?.ru, `missing region name ${region.id}`);
      }
      assert.equal(errors.length, 0, errors.join('\n'));
    }
    completed.push({ mode, regions: current.map.regions.length });
  }
  await page.locator('polygon.hex.region, polygon.hex.center').first().dispatchEvent('click');
  const regionName = current.map.toponyms.names['region:1'];
  assert.ok((await page.locator('.info-block--hex').allTextContents()).some(text => text.includes(regionName.ru)));
  assert.ok(!(await page.locator('svg text').allTextContents()).includes(regionName.ru));
  await setWorkspaceLanguage(page,'en');
  assert.ok((await page.locator('.info-block--hex').allTextContents()).some(text => text.includes(regionName.en)));
  await setWorkspaceLanguage(page,'ru');
  assert.ok((await page.locator('.info-block--hex').allTextContents()).some(text => text.includes(regionName.ru)));
  const count = current.map.regions.length;
  const previousDialogs = dialogMessages.length;
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
  assert.equal((await snapshot()).map.regions.length, count);
  assert.equal(dialogMessages.length, previousDialogs, 'land reroll never asks for confirmation');
  assert.equal((await snapshot()).map.toponyms.names['region:1'].en, regionName.en);
  const beforeCheckpointDelete=await snapshot();
  const priorDeleteDialogs=dialogMessages.length;
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  assert.equal(dialogMessages.length,priorDeleteDialogs,'ordinary river rollback never asks for confirmation');
  assert.equal((await snapshot()).map.regions.length, count - 1);
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  assert.deepEqual(stable(await snapshot()),stable(beforeCheckpointDelete),'undo restores the map before deletion');
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  assert.equal((await snapshot()).map.regions.length, count - 1);
  await openEditorTab(page,'files');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Загрузить JSON', exact: true }).click()
  ]);
  await chooser.setFiles({
    name: 'roundtrip.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(current))
  });
  // FileReader and React commit asynchronously after setInputFiles returns.
  // Wait for the imported map before clicking Export on a changing layout.
  await page.waitForFunction(() => document.querySelector('input[type=file]').value === ''
    && document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
  assert.equal((await snapshot()).map.regions.length, count);
  assert.equal((await snapshot()).map.toponyms.names['region:1'].ru, regionName.ru);
  assert.equal((await addRegion()).map.regions.length, count + 1);
  assert.equal(errors.length, 0, errors.join('\n'));
  // Inject once at the real transaction copy boundary after size selection.
  // RNG no longer uses Math.random; restore cloning before throwing so rollback works.
  const injectFailure = () => page.evaluate(() => {
    const original = window.structuredClone;
    let calls = 0;
    window.structuredClone = value => {
      if (++calls === 3) {
        window.structuredClone = original;
        throw new Error('injected browser generation failure');
      }
      return original(value);
    };
  });
  const beforeFailure = await snapshot();
  await injectFailure();
  await page.locator('polygon.hex.candidate').first().dispatchEvent('click');
  await page.getByRole('alert').waitFor();
  assert.deepEqual(stable(await snapshot()), stable(beforeFailure));
  await addRegion();
  assert.equal(await page.getByRole('alert').count(), 0);
  const beforeRegenFailure = await snapshot();
  if (draft) {
    const earlierLakes=beforeFailure.map.physicalGrid.smallLakes.lakes;
    const expandedLakes=beforeRegenFailure.map.physicalGrid.smallLakes.lakes;
    assert.ok(earlierLakes.some(lake=>!expandedLakes.some(current=>current.id===lake.id)),
      'the generated region invalidates a previously accepted lake');
  } else {
    for (const save of [beforeFailure, beforeRegenFailure]) {
      assert.equal(save.version, 10);
      assert.equal(save.map.physicalGrid, undefined);
      assert.equal(save.oneMileDraft, undefined);
      assert.equal(save.oneMileDraftHistory, undefined);
    }
  }
  await injectFailure();
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.deepEqual(stable(await snapshot()), stable(beforeRegenFailure));
  // A successful reroll must retain the seven-region rollback point as well.
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
  const rerolled = await snapshot();
  assert.equal(rerolled.map.regions.length, beforeRegenFailure.map.regions.length);
  assert.notDeepEqual(rerolled.generation, beforeRegenFailure.generation);
  // A note on an older region must survive alongside the recovered lake and its counter.
  const noteKey = '0,1', noteText = 'Lake checkpoint';
  await page.locator(`polygon.hex[data-hex-key="${noteKey}"]`).dispatchEvent('click');
  const edit = page.getByRole('button', {name:'Редактировать', exact:true});
  if (await edit.count()) await edit.click();
  await page.locator('.gm-notes .direct-value').click();
  await page.locator('#gm-notes-text').fill(noteText);
  await page.locator('#gm-notes-text').press('Escape');
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  assert.deepEqual((await snapshot()).map, {...beforeFailure.map,
    gmEntityNotes:{...beforeFailure.map.gmEntityNotes, ['hex:'+noteKey]:noteText}});
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.deepEqual(verboseLogs, [], 'ordinary mode must not emit debug console.log');
  // Regression: a sea-blocked pocket must generate atomically in the real UI.
  const pocket = JSON.parse(await fs.readFile(new URL('../fixtures/sea-pocket-map.json', import.meta.url), 'utf8'));
  pocket.generation=createGenerationState(1); // fixed continuation input for the sea-recovery regression
  await openEditorTab(page,'files');
  const [pocketChooser] = await Promise.all([
    page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Загрузить JSON', exact: true }).click()
  ]);
  await pocketChooser.setFiles({ name: 'sea-pocket.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pocket)) });
  await page.waitForFunction(() => document.querySelector('input[type=file]').value === ''
    && document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
  await openEditorTab(page,'generation');await page.locator('.gen-params select').nth(0).selectOption('auto');
  await selectCoast('mainland');
  const pocketBefore = await snapshot();
  await page.locator('polygon.hex.candidate[data-hex-key="3,-3"]').dispatchEvent('click', {}, { timeout: 120000 });
  const pocketAfter = await snapshot();
  assert.equal(pocketAfter.map.regions.length, pocketBefore.map.regions.length + 1);
  assert.deepEqual(pocketAfter.map.regions.slice(0, -1), pocketBefore.map.regions);
  assert.equal(await page.getByRole('alert').count(), 0);
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  assert.deepEqual((await snapshot()).map, pocketBefore.map);
  assert.equal(errors.length, 0, errors.join('\n'));
  // The reported marine turn must grow compactly without enclosing empty cells.
  const coastalFixture = JSON.parse(await fs.readFile(new URL('../fixtures/classic-coastal-seed42.json', import.meta.url), 'utf8'));
  coastalFixture.generation.streams.geography = 52;
  const importCoast = async data => {
    await page.locator('input[type="file"]').setInputFiles({
      name: 'island.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
    });
    await page.waitForFunction(() => document.querySelector('input[type=file]').value === ''
      && document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
    await openEditorTab(page,'generation');
  };
  const onCoast = key => page.locator(`polygon.hex[data-hex-key="${key}"]`);
  await importCoast(coastalFixture);
  await openEditorTab(page,'generation');await page.locator('.gen-params select').nth(0).selectOption('auto');
  const compactBefore = await snapshot();
  assert.equal(await onCoast('2,3').getAttribute('data-growth-kind'), 'marine');
  const candidateColors = locator => locator.evaluate(node => {
    const { fill, stroke } = getComputedStyle(node);
    return [fill, stroke];
  });
  assert.deepEqual(await candidateColors(onCoast('2,3')),
    await candidateColors(page.locator('polygon.hex.candidate[data-growth-kind="land"]').first()));
  assert.equal(await onCoast('3,3').getAttribute('data-sea-depth'), 'deep');
  await onCoast('2,3').click();
  const compactAfter = await snapshot();
  const occupiedKeys = map => new Set([
    ...Object.keys(map.terrainByHexKey),
    ...map.regions.flatMap(region => region.hexes.map(geometry.hexKey))
  ]);
  const occupiedBefore = occupiedKeys(compactBefore.map);
  const newKeys = new Set([...occupiedKeys(compactAfter.map)].filter(key => !occupiedBefore.has(key)));
  const pockets = geometry.findFillableEnclosedEmptyAreas(newKeys, occupiedBefore);
  assert.equal(pockets.length, 0, `Marine growth enclosed empty hexes: ${pockets.flat().map(geometry.hexKey)}`);
  const perimeter = [...newKeys].reduce((length, key) => {
    const [q, r] = key.split(',').map(Number);
    return length + geometry.getHexNeighbors({q, r}).filter(hex => !newKeys.has(geometry.hexKey(hex))).length;
  }, 0);
  assert.equal(newKeys.size, 53);
  assert.deepEqual(compactAfter.map.regions, compactBefore.map.regions);
  assert.ok(perimeter <= 80, `Marine turn perimeter is ${perimeter} edges`);
  assert.equal(compactAfter.map.waterPoiByHexKey['4,0'], 'underwater_cave');
  assert.equal(await onCoast('4,0').getAttribute('data-sea-depth'), 'coastal');
  assert.deepEqual(compactAfter.map.rivers, compactBefore.map.rivers);

  // A water-only turn has a generation checkpoint even though there is no new land region.
  const beforeMarineRerollDialogs = dialogMessages.length;
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
  const rerolledCoast = await snapshot();
  assert.equal(dialogMessages.length, beforeMarineRerollDialogs, 'coastal reroll never asks for confirmation');
  assert.notDeepEqual(rerolledCoast.map.terrainByHexKey, compactAfter.map.terrainByHexKey);
  assert.equal(rerolledCoast.map.terrainByHexKey['2,3'].terrainOverride, 'sea');
  assert.deepEqual(rerolledCoast.map.regions.slice(0, compactBefore.map.regions.length), compactBefore.map.regions);
  assert.deepEqual(rerolledCoast.map.rivers.slice(0, compactBefore.map.rivers.length), compactBefore.map.rivers);
  assertRiverTermini(rerolledCoast);
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  const undoneReroll = await snapshot();
  assert.deepEqual(undoneReroll.map, compactAfter.map);
  assert.deepEqual(undoneReroll.generation, compactAfter.generation);
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  const redoneReroll = await snapshot();
  assert.deepEqual(redoneReroll.map, rerolledCoast.map);
  assert.deepEqual(redoneReroll.generation, rerolledCoast.generation);

  // The two-pass per-hex rolls can produce two independently populated islands.
  coastalFixture.generation.streams.geography = 4;
  await importCoast(coastalFixture);
  const coastBefore = await snapshot();
  await onCoast('2,3').click();
  const coastAfter = await snapshot();
  assert.deepEqual(coastAfter.map.rivers.slice(0, coastBefore.map.rivers.length), coastBefore.map.rivers);
  assert.deepEqual(coastAfter.map.regions.slice(0, coastBefore.map.regions.length), coastBefore.map.regions);
  assert.equal(coastAfter.map.regions.length, coastBefore.map.regions.length + 2);
  const islands = coastAfter.map.regions.slice(coastBefore.map.regions.length);
  assert.deepEqual(islands.map(island => island.hexes.length), [2, 2]);
  assert.deepEqual(islands.map(island => island.centralPoiKind), ['village', 'cursed_place']);
  const originalSea = coastAfter.map.seas.find(sea => sea.id === 12);
  assert.ok(originalSea.hexKeys.includes('2,3'));
  assert.deepEqual(coastAfter.map.terrainByHexKey['-3,2'], coastBefore.map.terrainByHexKey['-3,2']);
  const islandKeysByRegion = new Map(islands.map(island => [island.id, new Set(island.hexes.map(hex => `${hex.q},${hex.r}`))]));
  for (const road of coastAfter.map.roads.slice(coastBefore.map.roads.length)) {
    const islandKeys = islandKeysByRegion.get(road.regionId);
    assert.ok(islandKeys, `road ${road.id} belongs to one generated island`);
    for (const {from, to} of road.segments) assert.ok(
      islandKeys.has(`${from.q},${from.r}`) && islandKeys.has(`${to.q},${to.r}`),
      `road ${road.id} stays on its own island`
    );
  }
  assertRiverTermini(coastAfter);
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  const coastUndone = await snapshot();
  assert.deepEqual(coastUndone.map, coastBefore.map);
  assert.deepEqual(coastUndone.generation, coastBefore.generation);
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  const coastRedone = await snapshot();
  assert.deepEqual(coastRedone.map, coastAfter.map);
  assert.deepEqual(coastRedone.generation, coastAfter.generation);
  const beforeMarineDeleteDialogs = dialogMessages.length;
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  assert.equal(dialogMessages.length, beforeMarineDeleteDialogs, 'deleting an unedited coastal turn needs no confirmation');
  assert.deepEqual((await snapshot()).map, coastBefore.map);
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  const coastRestoredAfterDelete = await snapshot();
  assert.deepEqual(coastRestoredAfterDelete.map, coastAfter.map);
  assert.deepEqual(coastRestoredAfterDelete.generation, coastAfter.generation);
  await onCoast('2,3').dispatchEvent('click');
  if (await edit.count()) await edit.click();
  await page.locator('[data-name-key="sea:12"]').click();
  await page.getByRole('textbox', { name: 'Название', exact: true }).fill('Северное море');
  const seaEnglishName = page.getByRole('textbox', { name: 'Название (English)', exact: true });
  await seaEnglishName.fill('North Sea');
  await seaEnglishName.press('Enter');
  await page.locator('.gm-notes .direct-value').click();
  await page.locator('#gm-notes-text').fill('Заметка на новом морском гексе');
  await page.locator('#gm-notes-text').press('Escape');
  const editedCoast = await snapshot();
  assert.equal(editedCoast.map.editorNames['sea:12'].en, 'North Sea');
  assert.equal(editedCoast.map.gmEntityNotes['hex:2,3'], 'Заметка на новом морском гексе');
  const coastalDocument = ({ map, counters, generation }) => ({ map, counters, generation });
  const expectDirectCoastalRollback = async (edited, label, expected=coastBefore) => {
    const dialogs = dialogMessages.length;
    await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
    assert.equal(dialogMessages.length, dialogs, label);
    const deleted = coastalDocument(await snapshot());
    assert.deepEqual(deleted, coastalDocument(expected));
    await page.getByRole('button', { name: 'Отменить', exact: true }).click();
    assert.deepEqual(coastalDocument(await snapshot()), coastalDocument(edited));
    await page.getByRole('button', { name: 'Повторить', exact: true }).click();
    assert.deepEqual(coastalDocument(await snapshot()), deleted);
    await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  };
  await expectDirectCoastalRollback(editedCoast, 'sea name and a note on disappearing water need no confirmation');
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  await onCoast('0,0').dispatchEvent('click');
  await page.locator('.gm-notes .direct-value').click();
  await page.locator('#gm-notes-text').fill('Новая заметка на старом берегу');
  await page.locator('#gm-notes-text').press('Escape');
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
  const notedCoast = await snapshot();
  assert.notDeepEqual(notedCoast.generation, coastAfter.generation, 'coastal reroll still works after a note edit');
  assert.equal(notedCoast.map.gmEntityNotes['hex:0,0'], 'Новая заметка на старом берегу');
  await expectDirectCoastalRollback(notedCoast, 'a private note on the surviving shore remains without a confirmation', {
    ...coastBefore,map:{...coastBefore.map,gmEntityNotes:{'hex:0,0':'Новая заметка на старом берегу'}}
  });

  // A subsequent land turn can reshape the coast without a marine checkpoint marker.
  await importCoast(coastalFixture);
  await onCoast('2,3').click();
  const beforeCoastalLand = await snapshot();
  await selectCoast('coast');
  await onCoast('-1,8').click();
  const afterCoastalLand = await snapshot();
  assert.equal(afterCoastalLand.map.regions.length, beforeCoastalLand.map.regions.length + 1);
  assert.notDeepEqual(afterCoastalLand.map.seas, beforeCoastalLand.map.seas);
  const beforeCoastalLandDeleteDialogs = dialogMessages.length;
  await openEditorTab(page,'generation');await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  assert.equal(dialogMessages.length, beforeCoastalLandDeleteDialogs, 'deleting coastal land needs no confirmation');
  const deletedCoastalLand = await snapshot();
  assert.deepEqual(coastalDocument(deletedCoastalLand), coastalDocument(beforeCoastalLand));
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  assert.deepEqual(stable(await snapshot()), stable(afterCoastalLand));
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  assert.deepEqual(stable(await snapshot()), stable(deletedCoastalLand));

  await importCoast(coastAfter);
  assert.deepEqual((await snapshot()).map, coastAfter.map);
  assert.equal(await onCoast('-1,8').getAttribute('data-growth-kind'), 'land');
  assert.equal(await onCoast('-1,9').getAttribute('data-growth-kind'), 'marine');
  await onCoast('-1,9').click();
  assert.equal((await snapshot()).map.terrainByHexKey['-1,9'].terrainOverride, 'sea');
  await importCoast(coastAfter);
  await selectCoast('auto');
  await onCoast('-1,8').click();
  assert.ok((await snapshot()).map.regions.at(-1).hexes.some(hex => hex.q === -1 && hex.r === 8));
  // This road ends at -1,3 and has just one free continuation.
  const roadExitFixture = structuredClone(coastalFixture);
  roadExitFixture.generation.streams.geography = 1;
  for (const segment of roadExitFixture.map.roads[0].segments) segment.kind = 'road';
  const roadRegion = roadExitFixture.map.regions.find(region => region.id === 2);
  roadRegion.pointsOfInterest = roadRegion.pointsOfInterest.filter(hex => geometry.hexKey(hex) !== '-1,3');
  delete roadRegion.pointOfInterestKinds['-1,3'];
  for (const order of ['original', 'permuted', 'edge-reversed']) {
    const input = structuredClone(roadExitFixture);
    const segments = input.map.roads[0].segments;
    if (order === 'permuted') segments.reverse();
    if (order === 'edge-reversed') {
      const end = segments[segments.length - 1];
      [end.from, end.to] = [end.to, end.from];
    }
    await importCoast(input);
    assert.equal(await onCoast('0,3').getAttribute('data-growth-kind'), 'land');
    const roadExitBefore = await snapshot();
    await onCoast('2,3').click();
    const roadExitAfter = await snapshot();
    assert.equal(roadExitAfter.map.terrainByHexKey['2,3'].terrainOverride, 'sea');
    assert.equal(roadExitAfter.map.terrainByHexKey['0,3'], undefined);
    const destination = { q: 0, r: 3 };
    const destinationRegion = roadExitAfter.map.regions.find(region => region.id === roadRegion.id);
    assert.deepEqual(destinationRegion.hexes, [...roadRegion.hexes, destination]);
    assert.deepEqual(destinationRegion.pointsOfInterest, [...roadRegion.pointsOfInterest, destination]);
    const oldRoad = roadExitBefore.map.roads[0];
    const continued = roadExitAfter.map.roads[0];
    assert.equal(continued.id, oldRoad.id);
    assert.equal(continued.regionId, oldRoad.regionId);
    const added = continued.segments.filter(s => [s.from, s.to].some(h => geometry.hexKey(h) === '0,3'));
    assert.equal(added.length, 1, order);
    assert.equal(added[0].kind, 'road');
    assert.deepEqual([added[0].from, added[0].to].map(geometry.hexKey).sort(), ['-1,3','0,3']);
    assert.deepEqual(continued.segments.filter(segment => segment !== added[0]), oldRoad.segments);
    assert.deepEqual(roadExitAfter.map.rivers.slice(0, roadExitBefore.map.rivers.length), roadExitBefore.map.rivers);
    assert.equal(await onCoast('0,3').getAttribute('data-growth-kind'), null);
    const occupiedBeforeRoadGrowth = occupiedKeys(roadExitBefore.map);
    const roadGrowth = new Set([...occupiedKeys(roadExitAfter.map)].filter(key => !occupiedBeforeRoadGrowth.has(key)));
    assert.equal(geometry.findFillableEnclosedEmptyAreas(roadGrowth, occupiedBeforeRoadGrowth).length, 0);
    await page.getByRole('button', { name: 'Отменить', exact: true }).click();
    assert.deepEqual(stable(await snapshot()), stable(roadExitBefore));
    await page.getByRole('button', { name: 'Повторить', exact: true }).click();
    assert.deepEqual(stable(await snapshot()), stable(roadExitAfter));
    await importCoast(roadExitAfter);
    assert.deepEqual(stable(await snapshot()), stable(roadExitAfter));
  }

  // The same island exercise uses a legal save with no room for the next ID.
  const roadLimitFixture = structuredClone(coastalFixture);
  roadLimitFixture.map.roads[0].id = Number.MAX_SAFE_INTEGER - 1;
  roadLimitFixture.counters.nextRoadId = Number.MAX_SAFE_INTEGER;
  await importCoast(roadLimitFixture);
  const limitBefore = await snapshot();
  const undo = page.getByRole('button', { name: 'Отменить', exact: true });
  const redo = page.getByRole('button', { name: 'Повторить', exact: true });
  const inactive=async control=>await control.count()===0||await control.isDisabled();
  const historyBefore = [await inactive(undo), await inactive(redo)];
  await onCoast('2,3').click();
  assert.match(await page.getByRole('alert').innerText(), /Не удалось достроить море/);
  const limitAfter = await snapshot();
  assert.deepEqual(stable(limitAfter), stable(limitBefore));
  assert.deepEqual([await inactive(undo), await inactive(redo)], historyBefore);
  await importCoast(limitAfter);
  assert.deepEqual(stable(await snapshot()), stable(limitBefore));
  await page.goto('http://127.0.0.1:4173/?generationDebug=1');
  await setWorkspaceLanguage(page,'ru');
  await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('42');await field.press('Tab');});
  await openEditorTab(page,'generation');await page.locator('input[name=world-mode][value='+JSON.stringify('mythic')+']').check();
  assert.equal(await page.locator('.gen-params').count(),0);
  await page.locator('polygon.hex.candidate').first().dispatchEvent('click');
  await page.waitForFunction(()=>document.querySelectorAll('.obstacles-layer line').length===24,{},{timeout:120000});
  assert.equal(await page.locator('.kingdom-progress').count(),0);
  const kingdomSave=await snapshot();
  assert.equal(kingdomSave.map.kingdoms.length,1);
  const kingdom=kingdomSave.map.kingdoms[0];
  const throneRegion=kingdomSave.map.regions.find(r=>r.id===kingdom.regionIds[0]);
  const throneHex={q:kingdom.origin.q+3,r:kingdom.origin.r+6};
  assert.deepEqual(throneRegion.anchorHex,throneHex);
  assert.deepEqual(throneRegion.centerHex,throneHex);
  assert.equal(throneRegion.centralPoiKind,'throne');
  assert.equal(kingdomSave.map.obstacles.length,24);
  assert.ok(await page.locator('.kingdom-boundaries line').count()>0);
  assert.ok((await page.locator('#side-panel-info').innerText()).includes('Королевство'));
  await openEditorSetting(page,'.rotate-map-button',control=>control.click());
  assert.equal(await page.locator('.obstacles-layer').getAttribute('transform'),await page.locator('.map-rotation-layer').getAttribute('transform'));
  await openEditorTab(page,'generation');assert.equal(await page.locator('input[name=world-mode][value=mythic]').isDisabled(),true);
  assert.equal(await page.locator('input[name=world-mode][value=classic]').count(),0);
  assert.deepEqual((await snapshot()).map,kingdomSave.map);
  await openEditorTab(page,'generation');await page.getByRole('button',{name:'Удалить последний регион',exact:true}).click();
  assert.equal(await page.locator('.obstacles-layer line').count(),0);
  await page.locator('input[type="file"]').setInputFiles({name:'mythic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(kingdomSave))});
  await page.waitForFunction(()=>document.querySelectorAll('.obstacles-layer line').length===24,{},{timeout:10000});
  assert.equal(await page.locator('.obstacles-layer line').count(),24);
  assert.deepEqual((await snapshot()).map,kingdomSave.map);
  const lakePage = await browser.newPage();
  await lakePage.route(/mc\.yandex/, route => route.abort());
  try {
    await lakePage.goto('http://127.0.0.1:4173/');
    const biome = lakePage.locator('.gen-biome-picker');
    const pickBiome=async id=>{if(await biome.getAttribute('open')===null)await biome.locator('summary').click();await biome.locator('[data-biome-option='+JSON.stringify(id)+']').click();};
    const coast = lakePage.locator('.gen-coast-field select');
    assert.equal(await coast.locator('option[value="great_lake"]').count(), 0);
    assert.equal(await biome.locator('[data-biome-option=great_lake] span').textContent(), 'Great Lake');
    await coast.selectOption('coast');
    await pickBiome('great_lake');
    assert.match(await lakePage.locator('.gen-params label').first().textContent(), /^Lake size/);
    await openEditorSetting(lakePage,'.world-seed-control input',async field=>{await field.fill('8');await field.press('Tab');});
    await openEditorTab(lakePage,'generation');await lakePage.locator('.gen-params select').first().selectOption('locality');
    const clickHint = lakePage.locator('.click-prompt-label[aria-label="Click Me!"]');
    assert.equal(await clickHint.getAttribute('data-hex-key'), '0,0');
    await lakePage.locator('polygon.hex.candidate[data-hex-key="0,0"]').dispatchEvent('click');
    await lakePage.waitForFunction(() => document.querySelectorAll('polygon.hex.region[data-hex-key], polygon.hex.center[data-hex-key]').length === 6);
    assert.match(await lakePage.locator('#side-panel-info').textContent(), /Great Lake/);
    assert.doesNotMatch(await lakePage.locator('#side-panel-info').textContent(), /Lowland mixed forest/);
    await lakePage.setViewportSize({ width:390, height:844 });
    assert.equal(await biome.locator('[aria-pressed=true]').getAttribute('data-biome-option'), 'great_lake');
    assert.equal(await clickHint.count(),0);
    const originalLake = await snapshot(lakePage);
    await pickBiome('auto');
    await openEditorTab(lakePage,'generation');await lakePage.getByRole('button', { name: 'Regenerate region', exact: true }).click();
    const regeneratedLake = await snapshot(lakePage);
    const assertLakeAtAnchor = ({ map }) => {
      const anchor = map.terrainByHexKey['0,0'];
      assert.equal(anchor?.terrainOverride, 'lake');
      const basin = map.regions.at(-1);
      assert.equal(basin.anchorHex.q, 0);
      assert.equal(basin.anchorHex.r, 0);
      assert.ok(basin.hexes.length >= 6 && basin.hexes.length <= 10);
      assert.ok(basin.hexes.every(({q, r}) => map.terrainByHexKey[`${q},${r}`]?.lakeId === anchor.lakeId));
    };
    assertLakeAtAnchor(regeneratedLake);
    assert.notDeepEqual(regeneratedLake.generation, originalLake.generation);
    await lakePage.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.deepEqual(stable(await snapshot(lakePage)), stable(originalLake));
    await lakePage.getByRole('button', { name: 'Redo', exact: true }).click();
    assert.deepEqual(stable(await snapshot(lakePage)), stable(regeneratedLake));
    await openEditorTab(lakePage,'generation');await lakePage.getByRole('button', { name: 'Regenerate region', exact: true }).click();
    const secondLake = await snapshot(lakePage);
    assertLakeAtAnchor(secondLake);
    assert.notDeepEqual(secondLake.generation, regeneratedLake.generation);
    assert.equal(await coast.inputValue(), 'coast');
    await coast.selectOption('mainland');
    await lakePage.locator('polygon.hex.candidate').first().dispatchEvent('click');
    await lakePage.waitForFunction(() => document.querySelectorAll('polygon.hex.region[data-hex-key], polygon.hex.center[data-hex-key]').length > 6);
  } finally {
    await lakePage.close();
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ clicks: clicks + 1, completed, regeneration: true, undo: true, jsonReload: true, errorRecovery: true, pageErrors: errors }));
} finally {
  await browser?.close();
  server.kill();
}
