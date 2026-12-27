import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const fixture = JSON.parse(await fs.readFile('test/fixtures/classic-coastal-seed42.json', 'utf8'));
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', process.env.REPRO_PORT ?? '4189', '--strictPort']);
await new Promise((resolve, reject) => {
  server.stdout.on('data', data => { if (data.toString().includes('Local:')) resolve(); });
  server.on('error', reject);
  server.on('exit', code => reject(new Error(`Vite exit ${code}`)));
});
const browser = await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const openCells = save => new Set([...save.map.regions.flatMap(r => r.hexes.map(h => `${h.q},${h.r}`)), ...Object.keys(save.map.terrainByHexKey)]);
const neighbors = ([q,r]) => [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].map(([dq,dr])=>`${q+dq},${r+dr}`);
function makeInput(state, type) {
  const input = structuredClone(fixture);
  input.generation.streams.geography = state;
  if (type === 'limit') {
    input.map.roads[0].id = Number.MAX_SAFE_INTEGER - 1;
    input.counters.nextRoadId = Number.MAX_SAFE_INTEGER;
  }
  if (type === 'endpoint') {
    input.map.roads[0].segments.forEach(segment => segment.kind = 'road');
    const region = input.map.regions.find(region => region.id === 2);
    region.pointsOfInterest = region.pointsOfInterest.filter(({q,r}) => q !== -1 || r !== 3);
    delete region.pointOfInterestKinds['-1,3'];
  }
  return input;
}
function summarize(save) {
  const occupied = openCells(save);
  const exits = neighbors([-1,3]).filter(key => !occupied.has(key));
  return { regions:save.map.regions.length, roads:save.map.roads.map(road=>road.id), nextRoadId: save.counters.nextRoadId, streams:save.generation.streams, terrain03:save.map.terrainByHexKey['0,3']??null, endpointFreeNeighbors:exits, endpointCandidates:save.map.candidateHexes.filter(h => exits.includes(`${h.q},${h.r}`)), regionIds:save.map.regions.map(r=>r.id), oldSeaSize:save.map.seas.find(s=>s.id===12)?.hexKeys.length };
}
async function repro(state, type) {
  const label = `${type}-${state}`;
  const page = await browser.newPage({viewport:{width:1500,height:1000}});
  const pageErrors = [];
  const errors = [];
  const dialogs = [];
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.accept(); });
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', msg => { if(msg.type() === 'error') errors.push(msg.text()); });
  await page.route(/mc\.yandex/, route=>route.abort());
  await page.goto(`http://127.0.0.1:${process.env.REPRO_PORT ?? '4189'}/`);
  await page.locator('.gen-params select').nth(0).selectOption('auto');
  const candidate = key => page.locator(`polygon.hex[data-hex-key="${key}"]`);
  async function importSave(save) {
    await page.getByRole('button',{name:'Load JSON',exact:true}).waitFor();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Load JSON',exact:true}).click()]);
    await chooser.setFiles({name:'Save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
    await page.waitForFunction(() => document.querySelector('input[type=file]').value === '' && !document.querySelector('.controls--transfer > button').disabled);
  }
  async function exportSave() {
    const menu = page.locator('details.export-menu');
    if (await menu.getAttribute('open') === null) await menu.locator('summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'JSON',exact:true}).click()]);
    return JSON.parse(await fs.readFile(await download.path(),'utf8'));
  }
  const input = makeInput(state,type);
  await fs.writeFile(`${label}-input.json`, JSON.stringify(input,null,2));
  await importSave(input);
  const marine = await candidate('2,3').getAttribute('data-growth-kind');
  assert.equal(marine,'marine');
  assert.equal((await page.getByRole('alert').allTextContents()).length,0);
  const before = await exportSave();
  assert.deepEqual(before.map.roads,input.map.roads);
  assert.deepEqual(before.generation,input.generation);
  assert.deepEqual(before.counters,input.counters);
  if (type === 'endpoint') assert.deepEqual(summarize(before).endpointFreeNeighbors,['0,3']);
  const undo = page.getByRole('button',{name:'Undo',exact:true});
  const redo = page.getByRole('button',{name:'Redo',exact:true});
  const historyBefore = [await undo.isEnabled(), await redo.isEnabled()];
  const before03 = { growth:await candidate('0,3').getAttribute('data-growth-kind'), cls:await candidate('0,3').getAttribute('class') };
  await fs.writeFile(`${label}-before.json`,JSON.stringify(before,null,2));
  await candidate('2,3').click();
  const historyAfter = [await undo.isEnabled(), await redo.isEnabled()];
  const after03 = { growth:await candidate('0,3').getAttribute('data-growth-kind'), cls:await candidate('0,3').getAttribute('class') };
  const clickAlerts = await page.getByRole('alert').allTextContents();
  const after = await exportSave();
  await fs.writeFile(`${label}-after.json`,JSON.stringify(after,null,2));
  if (type === 'endpoint' || after.counters.nextRoadId > Number.MAX_SAFE_INTEGER) await page.screenshot({path:`${label}-after.png`});
  const contents = save => [save.map,save.counters,save.generation,save.ui];
  assert.notDeepEqual(contents(after),contents(before));
  await undo.click();
  const undone = await exportSave();
  assert.deepEqual(contents(undone),contents(before));
  await redo.click();
  const redone = await exportSave();
  assert.deepEqual(contents(redone),contents(after));
  const old = openCells(before);
  const additions = new Set([...openCells(after)].filter(key=>!old.has(key)));
  const perimeter = [...additions].reduce((length,key)=>length+neighbors(key.split(',').map(Number)).filter(other=>!additions.has(other)).length,0);
  const fresh = await browser.newPage({viewport:{width:1500,height:1000}});
  await fresh.route(/mc\.yandex/, route=>route.abort());
  fresh.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.accept(); });
  fresh.on('console', msg => { if (msg.type() === 'error' && msg.text().startsWith('JSON import failed')) errors.push(msg.text()); });
  await fresh.goto(`http://127.0.0.1:${process.env.REPRO_PORT ?? '4189'}/`);
  const freshSnapshot = () => fresh.locator('polygon.hex.region').count();
  const freshBefore = await freshSnapshot();
  const [freshChooser] = await Promise.all([fresh.waitForEvent('filechooser'),fresh.getByRole('button',{name:'Load JSON',exact:true}).click()]);
  await freshChooser.setFiles({name:'Save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(after))});
  await fresh.waitForFunction(() => document.querySelector('input[type=file]').value === '' && !document.querySelector('.controls--transfer > button').disabled);
  const freshAfter = await freshSnapshot();
  if (type === 'limit' && after.counters.nextRoadId > Number.MAX_SAFE_INTEGER) {
    assert.deepEqual([freshBefore,freshAfter],[0,0]);
    assert.match(dialogs[0],/counters\.nextRoadId: safe integer in range/);
  } else {
    assert.ok(freshAfter > 0);
    assert.deepEqual(dialogs,[]);
  }
  await fresh.close();
  const result = {state,type,before:summarize(before),after:summarize(after),newHexes:additions.size,perimeter,inputsKept:JSON.stringify(before.map.roads)===JSON.stringify(after.map.roads.slice(0,before.map.roads.length)),before03,after03,historyBefore,historyAfter,clickAlerts,undoMatches:true,redoMatches:true,dialogs,freshBefore,freshAfter,pageErrors,errors};
  console.log(JSON.stringify(result));
  await page.close();
}
try {
  for(const [state,type] of [[1,'endpoint'],[1429274099,'limit'],[1816551016,'limit'],[1816551016,'control']]) await repro(state,type);
} finally { await browser.close();server.kill(); }
