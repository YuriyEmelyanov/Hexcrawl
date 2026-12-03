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
const server = spawn(process.execPath, [fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url)), 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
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
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await page.route(/mc\.yandex/, route => route.abort());
  const errors = [];
  const diagnostic = [];
  const verboseLogs = [];
  page.on('console', msg => { if (msg.type() === 'log') verboseLogs.push(msg.text()); });
  page.on('console', msg => { if (msg.type() === 'error') diagnostic.push(msg.text()); });
  page.on('pageerror', error => errors.push(error.message));
  let acceptCheckpointLoss=true,riverCheckpointPrompt='';
  page.on('dialog',async d=>{
    const riverWarning=/Будет восстановлено исходное состояние рек|Original river state will be restored|Будет восстановлена вода и берег|The checkpoint water and shore/;
    if(!riverWarning.test(d.message())&&isSmallLakeLossConfirmation(d)){await d.accept();return;}
    assert.match(d.message(),riverWarning);
    riverCheckpointPrompt=d.message();if(acceptCheckpointLoss)await d.accept();else await d.dismiss();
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
  assert.equal(await page.getByRole('button', { name: 'Undo', exact: true }).count(), 1, 'A fresh page starts in English');
  await page.getByRole('button', { name: 'Переключить на русский', exact: true }).click();
  await page.getByRole('textbox',{name:'Seed мира',exact:true}).fill('42');
  await page.getByRole('textbox',{name:'Seed мира',exact:true}).press('Tab');
  assert.equal(await page.getByRole('region', { name: 'Генератор названий' }).count(), 0);
  assert.equal(await page.locator('.info-block--debug').count(), 0, 'Ordinary import/generation must not depend on service diagnostics');
  const selectSize = () => page.locator('.gen-params select').nth(0).selectOption('locality');
  const selectCoast = mode => page.locator('.gen-params select').nth(3).selectOption(mode);
  // Chromium throttles rapid download bursts. Keep real exports below that
  // limit; each click must still produce a download and valid saved map.
  let lastDownloadAt = 0;
  async function snapshot() {
    const pause = 200 - (Date.now() - lastDownloadAt);
    if (pause > 0) await new Promise(resolve => setTimeout(resolve, pause));
    const menu = page.locator('details.export-menu');
    if (await menu.getAttribute('open') === null) await menu.locator('summary').click();
    let download;
    try {
      [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'JSON', exact: true }).click()
      ]);
    } catch (error) {
      console.error(JSON.stringify({ errors, diagnostic, events: await page.evaluate(() => window.__smokeEvents) }));
      throw error;
    }
    lastDownloadAt = Date.now();
    return JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  }
  const stable = data => { const {savedAt,...document}=data; return document; };
  async function addRegion() {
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
    if (current) await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    if(mode==='mainland'){
      // This expansion removes an automatic lake on the earlier map. Deleting
      // the region must restore the full original lake layer and ID counter.
      const seedField=page.getByRole('textbox',{name:'Seed мира',exact:true});
      await seedField.fill('1257875020');
      await seedField.press('Tab');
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
  await page.getByRole('button', { name: 'Switch to English' }).click();
  assert.ok((await page.locator('.info-block--hex').allTextContents()).some(text => text.includes(regionName.en)));
  await page.getByRole('button', { name: 'Переключить на русский' }).click();
  assert.ok((await page.locator('.info-block--hex').allTextContents()).some(text => text.includes(regionName.ru)));
  const count = current.map.regions.length;
  await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
  assert.equal((await snapshot()).map.regions.length, count);
  assert.equal((await snapshot()).map.toponyms.names['region:1'].en, regionName.en);
  const beforeCheckpointDelete=await snapshot();riverCheckpointPrompt='';acceptCheckpointLoss=false;
  await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  if(riverCheckpointPrompt){
    assert.match(riverCheckpointPrompt,/Будет восстановлено исходное состояние рек|Будет восстановлена вода и берег/);const afterCancelledDelete=await snapshot();delete afterCancelledDelete.savedAt;delete beforeCheckpointDelete.savedAt;assert.deepEqual(afterCancelledDelete,beforeCheckpointDelete,'cancel checkpoint loss preserves exact map');
    acceptCheckpointLoss=true;await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  }else acceptCheckpointLoss=true; // No retained river/marker loss needs no dialog.
  assert.equal((await snapshot()).map.regions.length, count - 1);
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
    && !document.querySelector('.controls--transfer > button').disabled);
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
  const earlierLakes=beforeFailure.map.physicalGrid.smallLakes.lakes;
  const expandedLakes=beforeRegenFailure.map.physicalGrid.smallLakes.lakes;
  assert.ok(earlierLakes.some(lake=>!expandedLakes.some(current=>current.id===lake.id)),
    'the generated region invalidates a previously accepted lake');
  await injectFailure();
  await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert.deepEqual(stable(await snapshot()), stable(beforeRegenFailure));
  // A successful reroll must retain the seven-region rollback point as well.
  await page.getByRole('button', { name: 'Перегенерировать регион', exact: true }).click();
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
  await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  assert.deepEqual((await snapshot()).map, {...beforeFailure.map,
    gmNotesByHexKey:{...beforeFailure.map.gmNotesByHexKey, [noteKey]:noteText}});
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.deepEqual(verboseLogs, [], 'ordinary mode must not emit debug console.log');
  // Regression: a sea-blocked pocket must generate atomically in the real UI.
  const pocket = JSON.parse(await fs.readFile(new URL('../fixtures/sea-pocket-map.json', import.meta.url), 'utf8'));
  pocket.generation=createGenerationState(1); // fixed continuation input for the sea-recovery regression
  const [pocketChooser] = await Promise.all([
    page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Загрузить JSON', exact: true }).click()
  ]);
  await pocketChooser.setFiles({ name: 'sea-pocket.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pocket)) });
  await page.waitForFunction(() => document.querySelector('input[type=file]').value === ''
    && !document.querySelector('.controls--transfer > button').disabled);
  await page.locator('.gen-params select').nth(0).selectOption('auto');
  await selectCoast('mainland');
  const pocketBefore = await snapshot();
  await page.locator('polygon.hex.candidate[data-hex-key="3,-3"]').dispatchEvent('click', {}, { timeout: 120000 });
  const pocketAfter = await snapshot();
  assert.equal(pocketAfter.map.regions.length, pocketBefore.map.regions.length + 1);
  assert.deepEqual(pocketAfter.map.regions.slice(0, -1), pocketBefore.map.regions);
  assert.equal(await page.getByRole('alert').count(), 0);
  await page.getByRole('button', { name: 'Удалить последний регион', exact: true }).click();
  assert.deepEqual((await snapshot()).map, pocketBefore.map);
  assert.equal(errors.length, 0, errors.join('\n'));
  // The reported marine turn must grow compactly without enclosing empty cells.
  const coastalFixture = JSON.parse(await fs.readFile(new URL('../fixtures/classic-coastal-seed42.json', import.meta.url), 'utf8'));
  coastalFixture.generation.streams.geography = 1429274099;
  const importCoast = async data => {
    await page.locator('input[type="file"]').setInputFiles({
      name: 'island.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
    });
    await page.waitForFunction(() => document.querySelector('input[type=file]').value === ''
      && !document.querySelector('.controls--transfer > button').disabled);
  };
  const onCoast = key => page.locator(`polygon.hex[data-hex-key="${key}"]`);
  await importCoast(coastalFixture);
  await page.locator('.gen-params select').nth(0).selectOption('auto');
  const compactBefore = await snapshot();
  assert.equal(await onCoast('2,3').getAttribute('data-growth-kind'), 'marine');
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
  assert.equal(compactAfter.map.waterPoiByHexKey['4,1'], 'underwater_cave');
  assert.equal(await onCoast('4,1').getAttribute('data-sea-depth'), 'coastal');
  assert.deepEqual(compactAfter.map.rivers, compactBefore.map.rivers);

  // An alternative continuation of the same save produces an island.
  coastalFixture.generation.streams.geography = 1816551016;
  await importCoast(coastalFixture);
  const coastBefore = await snapshot();
  await onCoast('2,3').click();
  const coastAfter = await snapshot();
  assert.deepEqual(coastAfter.map.rivers.slice(0, coastBefore.map.rivers.length), coastBefore.map.rivers);
  assert.deepEqual(coastAfter.map.regions.slice(0, -1), coastBefore.map.regions);
  assert.equal(coastAfter.map.regions.length, coastBefore.map.regions.length + 1);
  const island = coastAfter.map.regions.at(-1);
  const originalSea = coastAfter.map.seas.find(sea => sea.id === 12);
  assert.ok(originalSea.hexKeys.includes('2,3'));
  assert.deepEqual(coastAfter.map.terrainByHexKey['-3,2'], coastBefore.map.terrainByHexKey['-3,2']);
  const islandKeys = new Set(island.hexes.map(hex => `${hex.q},${hex.r}`));
  for (const road of coastAfter.map.roads.slice(coastBefore.map.roads.length)) {
    for (const {from, to} of road.segments) {
      assert.ok(islandKeys.has(`${from.q},${from.r}`) && islandKeys.has(`${to.q},${to.r}`));
    }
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
  await importCoast(coastAfter);
  assert.deepEqual((await snapshot()).map, coastAfter.map);
  assert.equal(await onCoast('7,1').getAttribute('data-growth-kind'), 'land');
  assert.equal(await onCoast('8,3').getAttribute('data-growth-kind'), 'marine');
  await onCoast('8,3').click();
  assert.equal((await snapshot()).map.terrainByHexKey['8,3'].terrainOverride, 'sea');
  await importCoast(coastAfter);
  await selectCoast('auto');
  await onCoast('7,1').click();
  assert.ok((await snapshot()).map.regions.at(-1).hexes.some(hex => hex.q === 7 && hex.r === 1));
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

  // Great Lake joins named freshwater components only after the water editor's choices.
  {
    const twoLakes = JSON.parse(await fs.readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
    const otherLake = {q:4,r:-6};
    const otherKey = geometry.hexKey(otherLake);
    const importedRegion = twoLakes.map.regions.at(-1);
    const newRegionId = Math.max(...twoLakes.map.regions.map(region=>region.id)) + 1;
    twoLakes.map.regions.push({
      ...importedRegion, id:newRegionId, hexes:[otherLake],centerHex:otherLake,anchorHex:otherLake,
      targetSize:1,finalSize:1,suppressCentralPoi:true,pointsOfInterest:[],pointOfInterestKinds:{}
    });
    const secondId=twoLakes.counters.nextLakeId++;
    twoLakes.map.terrainByHexKey[otherKey]={terrainOverride:'lake',lakeId:secondId};
    twoLakes.map.toponyms.names[`lake:${secondId}`]={...twoLakes.map.toponyms.names['lake:2'],ru:'Верхнее',en:'Upper Lake'};
    twoLakes.map.waterPoiByHexKey[otherKey]='underwater_cave';
    twoLakes.map.gmNotesByHexKey={...twoLakes.map.gmNotesByHexKey,[otherKey]:'Отметка второго озера'};
    const configureLake = async () => {
      await page.locator('.gen-params select').nth(3).selectOption('great_lake');
      await selectSize();
    };
    const candidate=onCoast('3,-6');
    const draft=page.locator('[data-water-draft]');
    const retained=draft.getByRole('combobox',{name:/Сохраняемое озеро/});
    const confirm=draft.locator('[data-water-confirm]');
    // Both existing river reaches give a cycle when they are joined through the lake.
    await importCoast(twoLakes);
    await configureLake();
    const incompatible=await snapshot();
    await candidate.click();
    await retained.selectOption(String(secondId));
    await draft.getByRole('alert').waitFor();
    assert.match(await draft.getByRole('alert').innerText(),/нельзя объединить/);
    assert.equal(await confirm.isDisabled(),true);
    await draft.locator('[data-water-reset]').click();
    assert.deepEqual(stable(await snapshot()),stable(incompatible));

    // Remove only the incompatible arm in the input. The remaining rivers and
    // crossings still have to survive the merge.
    twoLakes.map.rivers=twoLakes.map.rivers.filter(river=>river.id!==1);
    twoLakes.map.crossings=twoLakes.map.crossings.filter(crossing=>crossing.riverId!==1);
    twoLakes.map.riverFeatures={rapids:[],waterfalls:[]};
    delete twoLakes.map.toponyms.names['river:1'];
    await importCoast(twoLakes);
    await configureLake();
    const before=await snapshot();
    assert.equal(before.map.terrainByHexKey[otherKey].lakeId,secondId);
    assert.equal(await candidate.getAttribute('data-growth-kind'),'land');
    await candidate.click();
    await retained.waitFor();
    assert.equal(await confirm.isDisabled(),true);
    assert.deepEqual(stable(await snapshot()),stable(before));
    await retained.selectOption(String(secondId));
    await draft.locator('[data-water-loss="lake:2"]').waitFor({timeout:5000});
    assert.equal(await confirm.isDisabled(),true);
    for (const item of await draft.locator('[data-water-loss]').all()) await item.check();
    assert.equal(await confirm.isEnabled(),true);
    assert.deepEqual(stable(await snapshot()),stable(before));
    await draft.locator('[data-water-reset]').click();
    assert.deepEqual(stable(await snapshot()),stable(before));
    await candidate.click();
    assert.equal(await retained.inputValue(),'');
    await retained.selectOption(String(secondId));
    for (const item of await draft.locator('[data-water-loss]').all()) await item.check();
    await confirm.click();
    const after=await snapshot();
    assert.equal(after.map.terrainByHexKey['3,-6'].lakeId,secondId);
    assert.equal(after.map.terrainByHexKey['3,-7'].lakeId,secondId);
    assert.equal(after.map.terrainByHexKey[otherKey].lakeId,secondId);
    assert.deepEqual(after.map.toponyms.names[`lake:${secondId}`],before.map.toponyms.names[`lake:${secondId}`]);
    assert.equal(after.map.toponyms.names['lake:2'],undefined);
    assert.equal(after.map.gmNotesByHexKey[otherKey],before.map.gmNotesByHexKey[otherKey]);
    assert.equal(after.map.waterPoiByHexKey[otherKey],'underwater_cave');
    assert.equal(after.counters.nextLakeId,before.counters.nextLakeId);
    assert.deepEqual(after.map.roads,before.map.roads);
    assert.deepEqual(after.map.crossings,before.map.crossings);
    assert.deepEqual(after.map.rivers.map(r=>r.vertexPath),before.map.rivers.map(r=>r.vertexPath));
    const lakeNetwork=geometry.buildRegionRiverNetwork(after.map.rivers,before.map.rivers,after.map.regions,
      after.map.candidateHexes,new Map(Object.entries(after.map.terrainByHexKey)),false);
    assert.deepEqual(Array.from(lakeNetwork.issues),[]);
    assert.equal(validateRiverNetwork(lakeNetwork.network).valid,true);
    await page.getByRole('button',{name:'Отменить',exact:true}).click();
    assert.deepEqual(stable(await snapshot()),stable(before));
    await page.getByRole('button',{name:'Повторить',exact:true}).click();
    assert.deepEqual(stable(await snapshot()),stable(after));
    await importCoast(after);
    assert.deepEqual(stable(await snapshot()),stable(after));
  }
  await selectCoast('auto');
  await page.locator('.gen-params select').nth(0).selectOption('auto');
  // The same island exercise uses a legal save with no room for the next ID.
  const roadLimitFixture = structuredClone(coastalFixture);
  roadLimitFixture.map.roads[0].id = Number.MAX_SAFE_INTEGER - 1;
  roadLimitFixture.counters.nextRoadId = Number.MAX_SAFE_INTEGER;
  await importCoast(roadLimitFixture);
  const limitBefore = await snapshot();
  const undo = page.getByRole('button', { name: 'Отменить', exact: true });
  const redo = page.getByRole('button', { name: 'Повторить', exact: true });
  const historyBefore = [await undo.isDisabled(), await redo.isDisabled()];
  await onCoast('2,3').click();
  assert.match(await page.getByRole('alert').innerText(), /Не удалось достроить море/);
  const limitAfter = await snapshot();
  assert.deepEqual(stable(limitAfter), stable(limitBefore));
  assert.deepEqual([await undo.isDisabled(), await redo.isDisabled()], historyBefore);
  await importCoast(limitAfter);
  assert.deepEqual(stable(await snapshot()), stable(limitBefore));
  // Detailed logs and the existing profiler can be enabled independently.
  for (const query of ['?generationDebug=1', '?profile=1']) {
    const probe = await browser.newPage();
    await probe.route(/mc\.yandex/, route => route.abort());
    const logs = [];
    probe.on('console', msg => logs.push({ type: msg.type(), text: msg.text() }));
    await probe.goto(`http://127.0.0.1:4173/${query}`);
    await probe.locator('.gen-params select').nth(0).selectOption('locality');
    await probe.locator('.gen-params select').nth(3).selectOption('mainland');
    await probe.locator('polygon.hex.candidate').first().dispatchEvent('click');
    if (query.includes('profile')) {
      await probe.waitForTimeout(100);
      assert.ok(logs.some(log => log.text.includes('[PROFILE]')));
      assert.ok(logs.some(log => log.type === 'table'));
      assert.ok(!logs.some(log => log.text.includes('Biome selected')));
    } else {
      assert.ok(logs.some(log => log.type === 'log' && log.text.includes('Biome selected')));
      assert.ok(!logs.some(log => log.text.includes('[PROFILE]')));
    }
    await probe.close();
  }
  await page.goto('http://127.0.0.1:4173/');
  await page.getByRole('button', { name: 'Переключить на русский', exact: true }).click();
  await page.getByRole('textbox',{name:'Seed мира',exact:true}).fill('42');
  await page.getByRole('textbox',{name:'Seed мира',exact:true}).press('Tab');
  await page.getByRole('combobox',{name:'Режим',exact:true}).selectOption('mythic');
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
  await page.locator('.rotate-map-button').click();
  assert.equal(await page.locator('.obstacles-layer').getAttribute('transform'),await page.locator('.map-rotation-layer').getAttribute('transform'));
  await page.getByRole('combobox',{name:'Режим',exact:true}).selectOption('classic');
  assert.deepEqual((await snapshot()).map,kingdomSave.map);
  await page.getByRole('button',{name:'Удалить последний регион',exact:true}).click();
  assert.equal(await page.locator('.obstacles-layer line').count(),0);
  await page.locator('input[type="file"]').setInputFiles({name:'mythic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(kingdomSave))});
  await page.waitForFunction(()=>document.querySelectorAll('.obstacles-layer line').length===24,{},{timeout:10000});
  assert.equal(await page.locator('.obstacles-layer line').count(),24);
  assert.deepEqual((await snapshot()).map,kingdomSave.map);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ clicks: clicks + 1, completed, regeneration: true, undo: true, jsonReload: true, errorRecovery: true, pageErrors: errors }));
} finally {
  await browser?.close();
  server.kill();
}
