import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {openEditorDetail,mapSearch,openEditorSearch,openEditorTab} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {readFile} from 'node:fs/promises';
const server=await preview({preview:{host:'127.0.0.1',port:0}}), browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try{
 for(const [width,height,lang] of [[1363,936,'en'],[390,844,'ru']]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<500});
  const p=await context.newPage();p.setDefaultTimeout(10000);await p.goto(server.resolvedUrls.local[0]);await setWorkspaceLanguage(p,lang);
  const tab=k=>p.locator('[role=tab][data-vtt-tab="'+k+'"]');
  assert.equal(await tab('generation').getAttribute('aria-selected'),'true');
  assert.equal(await p.locator('[data-editor-section-title]:visible').count(),0);
  assert.equal(await tab('hexcrawl').count(),0);
  assert.equal(await p.locator('[data-vtt-enter-game]').count(),0);
  await p.locator('polygon.hex.candidate[data-hex-key]').first().click();
  const hex=p.locator('polygon.hex:not(.candidate)[data-hex-key]').first();await hex.waitFor();
  const box=await hex.boundingBox();await hex.click({position:{x:box.width*.15,y:box.height*.5}});
  assert.equal(await tab('hexcrawl').getAttribute('aria-selected'),'true');
  assert.notEqual(await tab('hexcrawl').locator('img').getAttribute('src'),await tab('generation').locator('img').getAttribute('src'));
  assert.equal(await p.locator('[data-vtt-enter-game]').getAttribute('aria-label'),lang==='ru'?'В игру':'Play');
  assert.equal(await mapSearch(p).isVisible(),false,'removed search does not occupy World panel');
  const selected=await p.locator('[data-selected-hex]').first().getAttribute('data-selected-hex');
  await openEditorTab(p,'generation');assert.equal(await p.locator('input[name=world-mode]').first().isVisible(),true);assert.equal(await mapSearch(p).isVisible(),false);
  await openEditorTab(p,'hexcrawl');assert.equal(await p.locator('[data-selected-hex]').first().getAttribute('data-selected-hex'),selected);assert.equal(await mapSearch(p).isVisible(),false);
  await openEditorDetail(p,'region');
  const name=p.locator('#editor-detail-region [data-name-key] button').first();
  const editable=await name.count()?name:p.locator('#editor-detail-region button[data-name-key]').first();
  await editable.click();const draft=p.getByRole('textbox',{name:lang==='ru'?'Название':'Name',exact:true});await draft.fill('Draft across tabs');
  await openEditorTab(p,'generation');await openEditorTab(p,'hexcrawl');
  assert.equal(await draft.inputValue(),'Draft across tabs');
  const play=p.locator('[data-vtt-enter-game]');await play.waitFor({state:'attached'});assert.equal(await play.isDisabled(),true);assert.equal(await play.isVisible(),false);
  await draft.press('Escape');
  await openEditorTab(p,'hexcrawl');assert.equal(await p.locator('.gen-params').isVisible(),false);
  await p.waitForFunction(()=>!document.querySelector('[data-vtt-enter-game]')?.disabled);
  await editable.click();const unique=lang==='ru'?'Особая земля проверки':'Unique QA lowlands';await draft.fill(unique);await draft.press('Enter');
  const finish=p.locator('[data-world-save]');await finish.waitFor();await finish.click();await finish.waitFor({state:'detached'});
  assert.equal(await p.getByRole('button',{name:lang==='ru'?'Отменить':'Undo',exact:true}).count(),0,'explicit World save checkpoints history');

  await openEditorTab(p,'generation');await p.locator('.export-menu summary').click();const [download]=await Promise.all([p.waitForEvent('download'),p.locator('[data-export="map"]').click()]);
  const data=await readFile(await download.path());assert.equal(JSON.parse(data).map.regions.length,1);assert.ok(JSON.stringify(JSON.parse(data).map).includes(unique));
  const [file]=await Promise.all([p.waitForEvent('filechooser'),p.locator(':is(.startup-load-map,.controls--transfer > button)').click()]);await file.setFiles({name:'roundtrip.json',mimeType:'application/json',buffer:data});
  await tab('hexcrawl').waitFor();await openEditorTab(p,'hexcrawl');
  assert.equal(await p.locator('[data-selected-hex]').first().getAttribute('data-selected-hex'),selected);
  await openEditorTab(p,'files');
  const authored=await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url));
  await p.locator('input[type=file]').setInputFiles({name:'six-regions.json',mimeType:'application/json',buffer:authored});
  await p.locator('[data-selected-hex="-1,-5"]').waitFor({state:'attached'});
  await openEditorDetail(p,'poi');
  const selectedIcon=p.locator('#side-panel-info .workspace-point-pictogram').first();
  await selectedIcon.waitFor();const src=await selectedIcon.getAttribute('src');
  assert.equal(src,await p.locator('[data-engraved-poi="-1,-5"] image.poi-marker').getAttribute('href'));
  assert.equal(await mapSearch(p).isVisible(),false);
  const names=[];
  for(const key of ['-1,-5','0,0']){
   const marker=p.locator(`[data-engraved-poi="${key}"]`);await marker.scrollIntoViewIfNeeded();
   await marker.press('Enter');await p.locator(`[data-selected-hex="${key}"]`).waitFor({state:'attached'});
   await openEditorDetail(p,'poi');const named=p.locator('#editor-detail-poi [data-name-key^=settlement]').first();
   const actual=(await named.textContent()).trim();names.push(actual);
   assert.match(actual,key==='-1,-5'?(lang==='ru'?/Истун/:/Istun/):(lang==='ru'?/Дирксбург/:/Dirksburg/));
   assert.equal(await selectedIcon.getAttribute('src'),await marker.locator('image.poi-marker').getAttribute('href'));
  }
  assert.equal(new Set(names).size,2,'distinct map objects retain distinct names');
  await context.close();console.log(width,lang,'generation, direct object selection/inline edit, separate file actions and round-trip');
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
