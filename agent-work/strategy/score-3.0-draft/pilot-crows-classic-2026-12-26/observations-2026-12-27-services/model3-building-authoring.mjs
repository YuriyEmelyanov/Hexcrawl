import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {openEditorDetail,openEditorTab,uploadEditorMap} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1363,height:936},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
const file=d=>({name:'two-villages.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
const a='poi:1:2,0',b='poi:2:3,0';
const fixture=regionFixture();fixture.ui.crowsEnabled=true;fixture.map.regions[1].pointsOfInterest=[{q:3,r:0}];fixture.map.regions[1].pointOfInterestKinds={'3,0':'village'};
fixture.map.crowsSettlements={starterGranted:true,byPoi:{[a]:{home:false,prosperity:10,buildings:[{type:'smithy',level:3}]},[b]:{home:false,prosperity:1,buildings:[{type:'smithy',level:2}]}}};
try{
 await page.goto(server.resolvedUrls.local[0]);await setWorkspaceLanguage(page,'en');await uploadEditorMap(page,file(fixture));await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 const snapshot=async()=>{await openEditorTab(page,'files');const menu=page.locator('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();const [f]=await Promise.all([page.waitForEvent('download'),menu.locator('[data-export="map"]').click()]);const d=JSON.parse(await readFile(await f.path(),'utf8'));await menu.locator('summary').click();return d;};
 const before=await snapshot();assert.equal(before.map.crowsSettlements.byPoi[a].buildings[0].level,3);assert.equal(before.map.crowsSettlements.byPoi[b].buildings[0].level,2);
 await openEditorDetail(page,'poi');const info=page.locator('[data-crows-village]:visible');const level=info.getByRole('combobox',{name:'Level 1',exact:true});await level.waitFor();assert.equal(await level.inputValue(),'3');assert.equal(await level.locator('option').filter({hasText:/^5$/}).count(),0);
 await level.selectOption('4');await level.and(page.locator('select:enabled')).waitFor();assert.equal(await level.inputValue(),'4');
 const after=await snapshot();assert.equal(after.map.crowsSettlements.byPoi[a].buildings[0].level,4);assert.deepEqual(after.map.crowsSettlements.byPoi[b],before.map.crowsSettlements.byPoi[b]);assert.deepEqual(after.map.regions,before.map.regions);
 await uploadEditorMap(page,file(after));await openEditorDetail(page,'poi');await level.waitFor();assert.equal(await level.inputValue(),'4');assert.deepEqual(errors,[]);
 console.log('PASS manual settlement authoring: selected Smithy L3→4, other L2 unchanged, no L5 option, persisted through native export/import; no price or paid construction action claimed.');
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
