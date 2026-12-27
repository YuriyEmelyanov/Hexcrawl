import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile,writeFile} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {openEditorDetail,openEditorTab,uploadEditorMap} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {freshR4,btn,tab} from './crows-r4-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {day,dayBtn,dayText,rolePane,selectRole,roleClose,requestRest,campConditions} from './crows-day-ui.mjs';
import {waitVttResume} from './vtt-start.mjs';
const out='/tmp/model3-remaining-geo';
const file=d=>({name:'two-beacons.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
const a='poi:1:0,0',b='poi:1:2,0';const fixture=regionFixture();fixture.ui.crowsEnabled=true;fixture.ui.selectedHex={q:2,r:0};
fixture.map.regions[0].pointsOfInterest.push({q:0,r:0});fixture.map.regions[0].pointOfInterestKinds['0,0']='village';fixture.map.regions[1].hexes.push({q:4,r:0});fixture.map.regions[1].finalSize++;
fixture.map.biomeOverrideByHexKey={};fixture.map.rivers=[];fixture.map.roads=[];fixture.map.crossings=[];
fixture.map.crowsSettlements={starterGranted:true,byPoi:{[a]:{home:false,prosperity:0,buildings:[{type:'beacon',level:1}]},[b]:{home:true,prosperity:0,buildings:[{type:'beacon',level:2}]}}};
let after;
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1363,height:936},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
let stage='editor setup';
try{
 await page.goto(server.resolvedUrls.local[0]);await setWorkspaceLanguage(page,'en');await uploadEditorMap(page,file(fixture));await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 const snapshot=async()=>{await openEditorTab(page,'files');const menu=page.locator('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();const [f]=await Promise.all([page.waitForEvent('download'),menu.locator('[data-export="map"]').click()]);const d=JSON.parse(await readFile(await f.path(),'utf8'));await menu.locator('summary').click();return d;};
 const before=await snapshot();const survey=async()=>{const row={}; for(const key of ['0,0','1,0','2,0','3,0','3,1','4,0']){await openEditorDetail(page,'hex');await page.locator(`polygon.hex[data-hex-key="${key}"]`).dispatchEvent('click');await page.locator(`[data-selected-hex="${key}"]`).waitFor({state:'attached'});const marker=page.locator('[data-crows-miasma]:visible');await marker.waitFor();row[key]=await marker.getAttribute('data-crows-miasma');}return row;};
 stage='survey initial union';const initial=await survey();console.log('INITIAL',initial);assert.ok(Object.values(initial).every(x=>x==='clear'));
 await page.locator('polygon.hex[data-hex-key="2,0"]').dispatchEvent('click');await openEditorDetail(page,'poi');const level=page.locator('[data-crows-village]:visible').getByRole('combobox',{name:'Level 1',exact:true});await level.waitFor();assert.equal(await level.inputValue(),'2');
 stage='shrink one beacon boundary';await level.selectOption('1');await level.and(page.locator('select:enabled')).waitFor();assert.equal(await level.inputValue(),'1');after=await snapshot();assert.equal(after.map.crowsSettlements.byPoi[b].buildings[0].level,1);assert.deepEqual(after.map.crowsSettlements.byPoi[a],before.map.crowsSettlements.byPoi[a]);assert.deepEqual(after.map.regions,before.map.regions);
 const narrowed=await survey();console.log('NARROWED',narrowed);assert.deepEqual(narrowed,{'0,0':'clear','1,0':'clear','2,0':'clear','3,0':'clear','3,1':'present','4,0':'present'});
 stage='reimport';await uploadEditorMap(page,file(after));assert.deepEqual(await survey(),narrowed);await writeFile(out+'/edited-map.json',JSON.stringify(after));console.log('PASS editor union and unchanged region/source with rollback-independent native export/import; errors',errors);assert.deepEqual(errors,[]);
}catch(e){console.error(stage,e.message);console.error((await page.locator('body').innerText()).slice(0,2000));throw e;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
// Start a room from the actual exported map. At q3 still protected; one step east exits both beacons.
const map=after;map.ui.selectedHex={q:3,r:0};
const {gm,guests:[guest],relay,errors:roomErrors,close}=await freshR4({map,heroSpecs:[{name:'Ada',rations:2,traits:{speed:6}}],guestCount:1});
const backup=async()=>{await tab(gm,'settings');const [d]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера'}).click()]);const b=JSON.parse(await readFile(await d.path(),'utf8'));return {snapshot:b.vttMaster.snapshot,raw:b};};
try{
 stage='room union check';await gm.evaluate(()=>{Math.random=()=>.999});let b=await backup();console.log('start keys',Object.keys(b.snapshot),Object.keys(b.raw));assert.deepEqual(b.snapshot.position,{q:3,r:0});
 await tab(gm,'hexcrawl');await rolePane(guest,['Ada']);await selectRole(guest,'Ada','forage');await roleClose(guest);await rolePane(gm,['Ada']);await roleClose(gm);await dayBtn(gm,'Роли').click();await dayText(gm,'1 рацион');
 await btn(guest,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();let summary=await gm.locator('[data-crow-rest-plan-summary]').innerText();console.log('Camp at 3,0',summary);assert.match(summary,/Вне Миазмы/);
 stage='cancel rest';const cancel=dayBtn(gm,'Отменить');console.log('cancel options',await cancel.count());if(!await cancel.count())console.log(await day(gm).innerText());await cancel.click();await gm.locator('[data-crow-rest-plan-summary]').waitFor({state:'detached'});
 await dayBtn(gm,'Встречи').click();for(let i=0;i<2;i++){let sk=dayBtn(gm,'Пропустить (решение мастера)');if(await sk.count()){await sk.click();await gm.waitForTimeout(200);}}
 stage='one-hex route';await clickVttNeighbor(guest,0);const confirm=gm.getByRole('button',{name:/Подтвердить ход|Confirm move/});await confirm.waitFor();const preview=await gm.locator('body').innerText();console.log('PREVIEW',preview);assert.match(preview,/1 гекс · 5 миль/);await gm.screenshot({path:out+'/route-before-confirm.png'});await confirm.click();await gm.getByText('3, 0 → 4, 0',{exact:true}).waitFor();await guest.waitForTimeout(500);console.log('guest markers',await guest.evaluate(()=>[...document.querySelectorAll('[data-vtt-position], [data-vtt-party], #position')].map(e=>[e.outerHTML.slice(0,200)])));
 const post=await backup();assert.deepEqual(post.snapshot.position,{q:4,r:0});assert.equal(post.snapshot.mapMode,'crows');assert.equal(post.raw.ui.crowsEnabled,true);assert.ok(post.raw.map.regions.some(r=>r.id===2&&r.hexes.some(h=>h.q===4&&h.r===0)));console.log('physical convention',post.raw.map.physicalGrid??null);const turns=post.snapshot.recovery.routeHistory.journal.active.turns;assert.equal(turns.length,1);console.log('turn',JSON.stringify(turns[0]));console.log('ROUTE',JSON.stringify(post.snapshot.recovery.routeHistory));await writeFile(out+'/route-readback.json',JSON.stringify({position:post.snapshot.position,mapMode:post.snapshot.mapMode,routeHistory:post.snapshot.recovery.routeHistory,regions:post.raw.map.regions}));
 await tab(gm,'hexcrawl');await btn(guest,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();summary=await gm.locator('[data-crow-rest-plan-summary]').innerText();console.log('Camp at 4,0',summary);assert.doesNotMatch(summary,/Вне Миазмы/);assert.match(summary,/Миазм/);await campConditions(gm);assert.equal(await day(gm).getByRole('checkbox',{name:'В Миазме',exact:true}).isChecked(),true);console.log('G03.4 local protection changes camp default, forage remains separate from protection');
 await gm.reload();await waitVttResume(gm);const persisted=await backup();assert.deepEqual(persisted.snapshot.position,post.snapshot.position);assert.deepEqual(persisted.snapshot.recovery.routeHistory.journal,post.snapshot.recovery.routeHistory.journal);assert.deepEqual(roomErrors,[]);
 console.log('PASS room route/camp F5',JSON.stringify(relay.commands));
}catch(e){console.error('ROOM BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,3000));throw e;}
finally{await close();}
