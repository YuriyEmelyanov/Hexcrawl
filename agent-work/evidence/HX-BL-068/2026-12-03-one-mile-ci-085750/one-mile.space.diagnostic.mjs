// ONE-MILE1 UI contract: one fixed existing world, no statistical generation series.
import {spawn,execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import {createGenerationHarness,prepareLegacyRefinedSave} from '../helpers/generation-harness.mjs';
import {withRequiredRiverSite,requiredRiverOwner} from '../helpers/river-required-variant.mjs';
import {createDetailGrid,detailCellCenter} from '../../src/detailGrid.ts';
import {assertScaleOnly,checkGeometryRefinement} from './geometry-refinement-evidence.mjs';
import {prepareFineEvidenceFixture,fineEvidenceSamples,checkFineCamera,checkFineObjectsAndPng,checkFineModeCandidates} from './one-mile-evidence.mjs';
const root=new URL('../../',import.meta.url),out=new URL('../../reports/ONE-MILE1-SPACE-DIAGNOSTIC/',import.meta.url);
await fs.mkdir(out,{recursive:true});
const h=createGenerationHarness(42);h.render();h.setWindow({alert:m=>{throw Error(m)},matchMedia:()=>({matches:false})});h.injectFunction('readTextFile',async f=>f.text);
await h.render().handleImportJson({target:{files:[{text:await fs.readFile(new URL('../fixtures/road-entry-zigzags.json',import.meta.url),'utf8')}],value:'x'}});
const prepared=h.render().previewOneMile();assert.ok(prepared);assert.equal(h.render().applyOneMilePreview(prepared),true);const geometryFixture=structuredClone(h.render().createSaveData());prepareFineEvidenceFixture(h);const fixture=structuredClone(h.render().createSaveData());
// P02: explicit legal F2 ford variant of the same existing world, no geometry edit.
fixture.map.crossings.find(c=>c.riverId===3).kind='ford';
geometryFixture.map.crossings.find(c=>c.riverId===3).kind='ford';
await h.render().handleImportJson({target:{files:[{text:JSON.stringify(geometryFixture)}],value:'legacy-base'}});
const geometryLegacySave=prepareLegacyRefinedSave(h);
// P03: keep one declared F3 segment as a legal F5 presentation variant so
// the real-map browser check covers the complete F1..F5 width scale.
const f5Sector=fixture.map.rivers.flatMap(r=>r.sectors).find(s=>s.fullness===3);assert.ok(f5Sector);f5Sector.fullness=5;
delete fixture.map.physicalGrid.selectedCell;delete fixture.map.physicalGrid.selectedWorldPoint;
for(const road of fixture.map.roads)fixture.map.editorNames[`road:${road.id}`]={ru:`OM дорога ${road.id}`,en:`OM route ${road.id}`};
for(const river of fixture.map.rivers){const name=fixture.map.toponyms.names[`river:${river.id}`];assert.ok(name);name.ru=`OM река ${river.id}`;name.en=`OM river ${river.id}`;}
// Validate fixture edits before launching a browser; rivers are toponyms, not editorNames.
await h.render().handleImportJson({target:{files:[{text:JSON.stringify(fixture)}],value:'x'}});assert.equal(h.render().createSaveData().version,15);
assert.equal(h.render().switchFineStep(1),true,h.render().editError);const oracle=fineEvidenceSamples(h,h.render().fineDisplay);
const server=spawn(process.execPath,[fileURLToPath(new URL('node_modules/vite/bin/vite.js',root)),'preview','--host','127.0.0.1','--port','4205','--strictPort'],{cwd:root,stdio:['ignore','pipe','inherit']});
let browser,page,baselineServer,baselineDir;const errors=[],alerts=[];
const manifest={source_head_sha:null,checkout_sha:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),checkout_tree:execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:root,encoding:'utf8'}).trim(),fixture:'road-entry-zigzags.json',screenshots:[],cases:[]};
if(process.env.GITHUB_EVENT_PATH){const event=JSON.parse(await fs.readFile(process.env.GITHUB_EVENT_PATH));manifest.source_head_sha=event.pull_request?.head.sha??process.env.GITHUB_SHA;}

try{
 await new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(Error(text)),10000);server.stdout.on('data',d=>{text+=d;if(text.replace(/\x1b\[[0-9;]*m/g,'').includes('Local:')){clearTimeout(timer);resolve();}});server.on('error',reject);server.on('exit',c=>reject(Error('preview '+c)));});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--renderer-process-limit=2']});
 page=await browser.newPage({viewport:{width:1500,height:1000}});page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{
   alerts.push(d.message());await d.dismiss();
 });
 await page.route(/mc\.yandex/,r=>r.abort());
 await page.addInitScript(()=>{window.__fineClicks=[];document.addEventListener('click',e=>{const row=e.target.closest?.('[data-fine-key],[data-fine-candidate]');if(row)window.__fineClicks.push({cell:row.getAttribute('data-fine-key'),candidate:row.getAttribute('data-fine-candidate'),detail:e.detail});},true);const clone=window.structuredClone;window.structuredClone=function(value){if(window.__failGeoPrepare&&value?.regions&&value?.physicalGrid){window.__failGeoPrepare=false;throw Error('GEO2 poi: detail-poi:1; river:3');}if(window.__failFineSave&&value?.regions&&value?.physicalGrid){window.__failFineSave=false;throw Error('Injected fine preparation failure');}return clone(value);};const make=URL.createObjectURL,click=HTMLAnchorElement.prototype.click,blobs=new Map();URL.createObjectURL=function(b){const url=make.call(this,b);if(b.type.startsWith('application/json'))blobs.set(url,b.text());return url;};HTMLAnchorElement.prototype.click=function(){if(this.download.endsWith('.json')&&blobs.has(this.href)){blobs.get(this.href).then(t=>window.__oneExport=JSON.parse(t));return;}return click.call(this);};});
 await page.addInitScript(()=>{const make=URL.createObjectURL;URL.createObjectURL=function(blob){if(blob.type.startsWith('image/svg+xml'))blob.text().then(text=>window.__oneSvg=text);return make.call(this,blob);};});
 await page.addInitScript(()=>{const read=FileReader.prototype.readAsText;FileReader.prototype.readAsText=function(file,...args){if(window.__holdFineImport){window.__releaseFineImport=()=>{window.__holdFineImport=false;read.call(this,file,...args);};return;}return read.call(this,file,...args);};});
 // Hold a real completed worker reply to exercise cancellation and a late
 // callback without substituting a fake geometry result or a fixed delay.
 await page.addInitScript(()=>{const Native=window.Worker;window.Worker=class extends Native{set onmessage(listener){super.onmessage=event=>{if(window.__holdFineScene){window.__releaseFineScene=()=>listener?.call(this,event);return;}listener?.call(this,event);};}};});
 await page.goto('http://127.0.0.1:4205/');
 const button=name=>page.getByRole('button',{name,exact:true});
 const snap=async()=>{await page.evaluate(()=>window.__oneExport=null);const menu=page.locator('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();await button('JSON').click();await page.waitForFunction(()=>window.__oneExport!==null);return page.evaluate(()=>{const d=window.__oneExport;delete d.savedAt;return d;});};
 const shot=async(name)=>{await page.evaluate(()=>document.fonts.ready);const bytes=await page.screenshot({path:new URL(name,out).pathname,type:'jpeg',quality:75,fullPage:true});manifest.screenshots.push({name,viewport:page.viewportSize(),mode:await page.locator('[data-fine-step]').inputValue()});};
 let locale='en';
 const lang=async next=>{if(locale===next)return;const show=button(locale==='en'?'Show language and social buttons':'Показать кнопки языка и соцсетей');if(await show.count())await show.click();await button(locale==='en'?'Переключить на русский':'Switch to English').click();locale=next;};
 const step=page.locator('[data-fine-step]');

 const waitSelected=key=>page.waitForFunction(key=>document.querySelector('[data-fine-selected]')?.getAttribute('data-fine-selected')===key,key);
 const pick=async key=>{await page.locator(`[data-fine-key="${key}"]`).click();await waitSelected(key);};
 await page.locator('input[type=file]').setInputFiles({name:'one-mile.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await step.waitFor();await page.waitForFunction(()=>!document.querySelector('.controls--transfer > button').disabled);
 await step.selectOption('1');await page.locator('[data-fine-scene-preparing]').waitFor({state:'detached'});await page.locator('[data-fine-world]').waitFor();
 const result=[];
 await page.evaluate(()=>{window.__keyboard=[];document.addEventListener('keydown',e=>window.__keyboard.push([e.key,e.target.closest('[data-fine-key]')?.getAttribute('data-fine-key')]),true);});
 for(const width of [390,320]) {
   await page.setViewportSize({width,height:1000});await page.locator('.map-viewport').scrollIntoViewIfNeeded();
   for(let sample=0;sample<12;sample++){
     await pick('0,0');const panel=page.locator('[data-fine-panel]');
     await panel.getByRole('button',{name:'Edit',exact:true}).click();
     await page.getByLabel('Hex note',{exact:true}).fill('English draft');
     await page.locator('[data-fine-editor]').getByRole('button',{name:'Cancel',exact:true}).click();
     await page.locator('[data-fine-key="1,0"]').press('Space');
     const immediate=await page.locator('[data-fine-selected]').getAttribute('data-fine-selected');
     await waitSelected('1,0');result.push({width,sample,immediate,settled:'1,0'});
   }
 }
 assert.deepEqual(errors,[]);const events=await page.evaluate(()=>window.__keyboard.filter(([key])=>key===' '));
 assert.deepEqual(events,Array.from({length:24},()=>[' ','1,0']));
 console.log(JSON.stringify({result,events:events.length}));
} finally {await browser?.close();server.kill('SIGTERM');}
