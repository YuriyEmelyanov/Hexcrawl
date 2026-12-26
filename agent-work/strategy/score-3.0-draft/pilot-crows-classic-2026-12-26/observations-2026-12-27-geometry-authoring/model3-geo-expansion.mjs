import {openEditorDetail,openEditorSetting,mapSearch,openEditorSearch,closeEditorSearch,openEditorTab,editorAction} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {isSmallLakeLossConfirmation} from './small-lake-confirmations.mjs';
import {runEntityNameLifecycle} from './entity-name-lifecycle.mjs';
import {runPoiLifecycle} from './poi-lifecycle.mjs';
import {runWaterLifecycle} from './model3-water-lifecycle.mjs';
import {runRegionLifecycle} from './model3-region-lifecycle.mjs';
import {createGenerationState} from '../../src/worldRandom.ts';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {stripVTControlCharacters} from 'node:util';
const root=new URL('../../',import.meta.url);
const fixture=JSON.parse(await fs.readFile(new URL('../fixtures/import-v2/manual-edit-map.json',import.meta.url)));
const manifest=JSON.parse(await fs.readFile(new URL('../fixtures/import-v2/manifest.json',import.meta.url)));
const server=spawn(process.execPath,[fileURLToPath(new URL('node_modules/vite/bin/vite.js',root)),'preview','--host','127.0.0.1','--port','4181','--strictPort'],{cwd:root,stdio:['ignore','pipe','inherit']});
let browser;
try {
 await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error(output)),10000);server.stdout.on('data',data=>{output+=data;if(stripVTControlCharacters(output).includes('Local:')){clearTimeout(timer);resolve();}});server.on('error',reject);server.on('exit',c=>reject(Error('preview '+c)));});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1500,height:1100}}), errors=[],alerts=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{if(isSmallLakeLossConfirmation(d)||/Будет восстановлено исходное состояние рек|Original river state will be restored|Будет восстановлена вода|The checkpoint water/.test(d.message())){await d.accept();return;}alerts.push(d.message());await d.dismiss();});
 await page.route(/mc\.yandex/,route=>route.abort());
 await page.addInitScript(()=>{
   let seed=42;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   // Observe actual JSON export serialization, suppressing only the OS download
   // for repeated snapshots (Chromium throttles bursts of 300 downloads).
   const make=URL.createObjectURL,click=HTMLAnchorElement.prototype.click,blobs=new Map();
   URL.createObjectURL=function(blob){const url=make.call(this,blob);if(blob.type.startsWith('application/json'))blobs.set(url,blob.text());return url;};
   HTMLAnchorElement.prototype.click=function(){if(this.download.endsWith('.json')&&blobs.has(this.href)){blobs.get(this.href).then(text=>window.__exported=JSON.parse(text));return;}return click.call(this);};
   const clone=window.structuredClone;
   window.structuredClone=function(value){if(window.__failNamePreparation&&value?.regions&&value?.toponyms){window.__failNamePreparation=false;throw Error('injected rename preparation');}if(window.__failPreparation&&value?.schema==='hexcrawl-map'){window.__failPreparation=false;throw Error('injected before import commit');}return clone(value);};
   const read=FileReader.prototype.readAsText;
   FileReader.prototype.readAsText=function(file){
     if(window.__delayRead){window.__delayRead=false;window.__releaseRead=()=>read.call(this,file);return;}
     if(window.__failRead){window.__failRead=false;queueMicrotask(()=>this.onerror(new ProgressEvent('error')));return;}
     return read.call(this,file);
   };
 });
 await page.goto('http://127.0.0.1:4181/?generationDebug=1');
 await setWorkspaceLanguage(page,'ru');
  await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('42');await field.press('Tab');});
 const button=name=>page.getByRole('button',{name,exact:true});
 async function snapshot(){
   await page.evaluate(()=>window.__exported=null);
   const prior=await page.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');await openEditorTab(page,'files');const menu=page.locator('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
   await page.locator('[data-export="map"]').click();await page.waitForFunction(()=>window.__exported!==null);
   const data=await page.evaluate(()=>{const d=window.__exported;delete d.savedAt;return d;});await menu.locator('summary').click();if(prior)await openEditorTab(page,prior);return data;
 }
 async function load(data){if(typeof data==='string')data=JSON.parse(data);data=structuredClone(data);data.ui={...data.ui,crowsEnabled:process.env.MODEL3_PROFILE==='crows'};const prior=await page.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');await openEditorTab(page,'generation');await page.locator('input[type=file]').setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(typeof data==='string'?data:JSON.stringify(data))});await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});await page.waitForFunction(()=>document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');if(prior)await openEditorTab(page,prior);const accepted=await snapshot();assert.equal(!!accepted.ui.crowsEnabled,process.env.MODEL3_PROFILE==='crows','accepted profile matches requested mode');}
 const select=async key=>page.locator(`polygon.hex[data-hex-key="${key}"]`).dispatchEvent('click');
 async function ensureEdit(){const edit=button('Редактировать');if(await edit.count())await edit.click();}
 async function biome(kind){await openEditorDetail(page,'hex');await ensureEdit();await button('Изменить биом гекса').click();await page.getByRole('combobox',{name:'Изменить биом гекса',exact:true}).selectOption(kind);}
 async function poi(kind){
   await ensureEdit();await openEditorDetail(page,'poi');await button('Редактировать точку интереса').or(button('Добавить точку интереса')).first().click();
   await page.getByRole('combobox',{name:'Выберите точку интереса',exact:true}).selectOption(kind);
 }
 async function addRegion(){
   await openEditorTab(page,'generation');const before=await snapshot();const candidates=page.locator('polygon.hex.candidate');const count=await candidates.count();
   for(let i=0;i<count;i++){
     await candidates.nth(i).dispatchEvent('click');await page.waitForFunction(()=>document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
     const after=await snapshot();if(after.map.regions.length>before.map.regions.length)return after;
     assert.deepEqual(after,before,'failed generation is atomic');
   }
   assert.fail('No candidate could generate a region');
 }
 async function transaction(action){const before=await snapshot();await action();const after=await snapshot();assert.notDeepEqual(after,before);await button('Отменить').click();assert.deepEqual(await snapshot(),before);await button('Повторить').click();assert.deepEqual(await snapshot(),after);return after;}
 const occupied=JSON.parse(await fs.readFile(new URL('../fixtures/classic-coastal-seed42.json',import.meta.url)));await load(occupied); await openEditorTab(page,'generation');const before=await snapshot();
 const after=await addRegion();
 assert.equal(after.map.regions.length,before.map.regions.length+1);
 assert.ok(before.map.roads.length&&Object.keys(before.map.gmNotesByHexKey??{}).length&&before.map.regions.some(r=>r.pointsOfInterest.length));for(const old of before.map.regions){const now=after.map.regions.find(x=>x.id===old.id);assert.ok(now);assert.deepEqual(now.pointsOfInterest,old.pointsOfInterest);assert.ok(old.hexes.every(h=>now.hexes.some(n=>n.q===h.q&&n.r===h.r)));}
 for(const [key,val] of Object.entries(before.map.gmNotesByHexKey??{})) assert.deepEqual(after.map.gmNotesByHexKey[key],val);
 for(const road of before.map.roads) assert.deepEqual(after.map.roads.find(x=>x.id===road.id),road);
 await button('Отменить').click();assert.deepEqual(await snapshot(),before);await button('Повторить').click();assert.deepEqual(await snapshot(),after);
 await load(after);assert.deepEqual(await snapshot(),after);
 console.log('Region expansion: old stable IDs, POIs, roads, notes, undo/redo/export/import',JSON.stringify({profile:process.env.MODEL3_PROFILE,before:before.map.regions.length,after:after.map.regions.length,roads:before.map.roads.length,notes:Object.keys(before.map.gmNotesByHexKey??{}).length}));
 assert.deepEqual(errors,[]); console.log('GEOGRAPHY PASS',process.env.MODEL3_PROFILE,browser.version());
} finally {if(browser)await browser.close();server.kill();}
