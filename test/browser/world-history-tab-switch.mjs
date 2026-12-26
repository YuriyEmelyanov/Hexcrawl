import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
try {
 for(const [width,height] of [[1363,936],[390,844]]) {
  const context=await browser.newContext({viewport:{width,height},acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const visible=s=>page.locator(s+':visible');
  const undo=visible('[data-command-label="Назад"]'),redo=visible('[data-command-label="Вперёд"]'),save=visible('[data-world-save]');
  const fixture=regionFixture('classic',{river:'directed'});fixture.map.world={name:'Мир проверки',description:'Исходное описание'};
  await page.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
  await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await page.locator('input[type=file]').first().setInputFiles({name:'history.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await page.locator('polygon.hex[data-hex-key="2,0"]:not(.candidate)').waitFor({state:'attached'});
  await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  const tab=async key=>{const target=visible(`[data-vtt-tab=${key}]`);if(await target.getAttribute('aria-selected')!=='true')await target.click();};
  const world=async()=>{await tab('hexcrawl');await visible('[data-editor-detail=world]').click();};
  const readName=()=>visible('[data-world-info] button.direct-value').first().textContent();
  const editName=async name=>{await visible('[data-world-info]').getByRole('button',{name:'Название мира'}).click();const field=visible('[data-world-info]').getByRole('textbox',{name:'Название мира'});await field.fill(name);await field.press('Enter');};
  const snapshot=async()=>{await tab('generation');const menu=visible('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();const download=page.waitForEvent('download');await visible('[data-export="map"]').click();const value=JSON.parse(await readFile(await (await download).path(),'utf8'));delete value.savedAt;await menu.locator('summary').click();await world();return value;};
  await world();await visible('[data-world-info]').getByRole('button',{name:'Название мира'}).waitFor();assert.equal(await readName(),'Мир проверки');const before=await snapshot();assert.equal(before.map.world.name,'Мир проверки');assert.equal(await undo.count(),0);assert.equal(await redo.count(),0);
  await editName('Проверка повтора');await undo.waitFor();const edited=await snapshot();assert.equal(edited.map.world.name,'Проверка повтора');
  await undo.click();await redo.waitFor();assert.equal(await readName(),'Мир проверки');
  assert.deepEqual(await snapshot(),before,'export after undo preserves exact accepted document');
  await redo.waitFor();await redo.click();assert.equal(await readName(),'Проверка повтора');
  assert.deepEqual(await snapshot(),edited,'redo after export exactly restores document');
  await tab('settings');await world();await save.click();await save.waitFor({state:'detached'});assert.equal(await undo.count(),0,'save checkpoints world edits');assert.equal(await redo.count(),0);
  assert.deepEqual(await snapshot(),edited,'save does not change document');assert.equal(await undo.count(),0);assert.equal(await redo.count(),0);
  await editName('Новое изменение');await undo.click();await redo.waitFor();await save.click();await save.waitFor({state:'detached'});assert.equal(await redo.count(),0,'saving the undone state discards unaccepted redo');
  assert.deepEqual(await snapshot(),edited);assert.equal(await redo.count(),0);assert.equal(await undo.count(),0);assert.deepEqual(errors,[]);await context.close();
  console.log('World edit undo/export/redo and explicit save checkpoint PASS '+width);
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
