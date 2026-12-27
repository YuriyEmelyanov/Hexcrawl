import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';
import {day,dayBtn,dayText,rolePane,roleField,roleSave,roleClose,selectRole,openEncounterNote,requestRest,campConditions,campChecks,setCheckbox} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const contexts=await Promise.all([{viewport:{width:1363,height:936}},{viewport:{width:390,height:844},hasTouch:true}].map(v=>browser.newContext(v)));
const relay=createVttLoopbackFixture();await Promise.all(contexts.map(c=>relay.attach(c)));
const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
const errors=[];for(const p of [gm,guest]){p.setDefaultTimeout(25000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',async d=>{console.log('DIALOG',d.message());await d.dismiss();});}
const tab=(p,k)=>p.locator('[role=tab][data-vtt-tab="'+k+'"]').click();
const dialog=p=>p.getByRole('dialog',{name:'Отряд'});
const btn=(p,name)=>dialog(p).getByRole('button',{name,exact:true});
const waitText=(p,s)=>dialog(p).getByText(s,{exact:false}).first().waitFor();
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const portraits=p=>p.locator('.battle-scene-actor-strip [data-battle-participant]');
const token=(p,n)=>field(p).locator('[data-battle-token][aria-label="'+n+'"]');
const waitPos=(p,k)=>p.waitForFunction(k=>(document.querySelector('[data-vtt-position]')?.textContent??document.querySelector('#position')?.value)===k,k);
const status=p=>p.locator('[data-battle-share]');
let stage='start';
const backup=async()=>{await tab(gm,'settings');const [d]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера'}).click()]);return JSON.parse(await readFile(await d.path(),'utf8'))};
try{
 const origin=server.resolvedUrls.local[0]+'?lang=ru';
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;fixture.map.regions[0].pointsOfInterest.push({q:1,r:0});fixture.map.regions[0].pointOfInterestKinds['1,0']='lair';fixture.map.gmNotesByHexKey['1,0']='fixed location, black stone';
 await gm.goto(origin);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'encounter-link.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang','ru');
 await guest.goto(invitation.href);await tab(guest,'characters');await guest.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
 stage='guest hero and forage';
 const hero='Руна',ration=crypto.randomUUID();const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:hero,description:'Encounter fixture, no automatic companion',crow:{edition:'PT3',version:1,stamina:7,maxStamina:7,mind:0,strength:1,agility:2,speed:5,effort:1,maxEffort:2,cruelty:0,xp:0,level:1,restedXP:0,slotEntry1:ration}},items:[{id:ration,name:'Ration',quantity:2,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}}],pets:[],cargo:[]};
 await guest.locator('.crow-create-toggle').click();const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);await picker.setFiles({name:'encounter-hero.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.locator('[data-crow-hero-tab]').filter({hasText:hero}).waitFor();
 await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:hero}).waitFor();
 await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();await dialog(gm).getByRole('button',{name:new RegExp(hero+' (взять|в отряд|take)','i')}).click();await dialog(gm).getByRole('button',{name:hero+' на базу',exact:true}).waitFor();if((await dialog(gm).innerText()).includes('Осталось 1 гекс ·')){
  // Master pace confirmation returns directly to the map. A second Close
  // races with the successful save and fails once the modal is gone.
  await dialog(gm).getByRole('button',{name:/Быстро/}).click();
  await gm.locator('dialog.jr-dialog[open]').waitFor({state:'detached'});
 }else{
  await btn(gm,'Закрыть').click();
  await gm.locator('dialog.jr-dialog[open]').waitFor({state:'detached'});
 }
 await tab(guest,'hexcrawl');await rolePane(guest,[hero]);await selectRole(guest,hero,'forage');await roleClose(guest);
 await rolePane(gm,[hero]);
 await roleField(gm,hero).locator('option:checked').filter({hasText:'Собирать пищу'}).waitFor({state:'attached'});await roleClose(gm);await dayBtn(gm,'Роли').click();
 await dayText(gm,'1 рацион');assert.equal(await day(gm).locator('.cp-roll-role').count(),0);
 const fixed=await backup();console.log('fixed POI',fixed.map.regions[0].pointOfInterestKinds, fixed.map.toponyms.names, fixed.map.gmNotesByHexKey);assert.equal(fixed.map.regions[0].pointOfInterestKinds['1,0'],'lair');await tab(gm,'hexcrawl');await dayBtn(gm,'Роли').click();
 // The GM can resolve a planned encounter slot before travel. The first
 // movement rolls any remaining slot automatically; seed the authority dice
 // before it, not after an encounter has already been generated.
 stage='skip empty planned encounter slot';
 await dayBtn(gm,'Встречи').click();
 await dayBtn(gm,'Пропустить (решение мастера)').click();await dayText(gm,'Пропущено мастером');await dayBtn(gm,'Роли').click();await dayText(gm,'Свежая пища: 1');await dayBtn(gm,'Встречи').click();
 assert.equal(await dayBtn(gm,'Подготовить бой').count(),0,'no composition: no link button');
 stage='player movement and automatic encounter';
 await gm.evaluate(()=>{window.__encRandom=Math.random;Math.random=()=>.25;});
 await clickVttNeighbor(guest,3);await gm.getByRole('button',{name:/Подтвердить ход|Confirm move/}).click();await waitPos(gm,'1,0');
 await dayBtn(gm,'Встречи').click();

 const choose=day(gm).getByRole('combobox',{name:'Тип логова'});await choose.waitFor();
 const location=async()=>{const b=await backup();assert.equal(b.map.regions[0].pointOfInterestKinds['1,0'],'lair');assert.deepEqual(b.map.regions[0].pointsOfInterest,fixed.map.regions[0].pointsOfInterest);assert.deepEqual(b.map.toponyms.names,fixed.map.toponyms.names);assert.deepEqual(b.map.gmNotesByHexKey,fixed.map.gmNotesByHexKey);return b;};
 stage='lair choice first roll';await choose.selectOption('angel');const suggested=day(gm).locator('.cp-check').filter({has:gm.getByRole('button',{name:'Подготовить бой'})});await suggested.waitFor();console.log('first',await suggested.innerText());const first=await location();const firstCheck=first.vttMaster.snapshot.recovery.expedition.procedure.checks.find(c=>c.category==='nearby');assert.ok(firstCheck.suggestion.actors.length);assert.deepEqual(first.vttMaster.snapshot.position,{q:1,r:0});console.log('firstCheck',JSON.stringify(firstCheck));
 stage='change lair encounter suggestion';await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();await choose.selectOption('undead');await suggested.locator('p').filter({hasText:/×/}).filter({hasNotText:/Ангел/}).first().waitFor();await suggested.waitFor();console.log('second',await suggested.innerText());const second=await location();const secondCheck=second.vttMaster.snapshot.recovery.expedition.procedure.checks.find(c=>c.category==='nearby');assert.notDeepEqual(firstCheck.suggestion.actors,secondCheck.suggestion.actors);assert.deepEqual(second.vttMaster.snapshot.position,{q:1,r:0});console.log('secondCheck',JSON.stringify(secondCheck));
 stage='same geographic location linked scene not automatic occupation';await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();await dayBtn(gm,'Подготовить бой').click();await field(gm).waitFor();await status(gm).waitFor();assert.equal(await status(gm).getAttribute('aria-pressed'),'false');await gm.screenshot({path:'/tmp/model3-remaining-geo/lair-scene.png'});const linked=await location();const snap=linked.vttMaster.snapshot;const scene=snap.recovery.battleScene;const checked=snap.recovery.expedition.procedure.checks.find(c=>c.category==='nearby');assert.equal(checked.battleSceneId,scene.id);assert.deepEqual(scene.hex,{q:1,r:0});assert.ok(scene.participants.some(p=>p.kind==='opponent'));assert.equal(scene.poiId,undefined);console.log('goe',JSON.stringify({fixed:{poi:'poi:1:1,0',kind:linked.map.regions[0].pointOfInterestKinds['1,0'],note:linked.map.gmNotesByHexKey['1,0']},first:firstCheck.suggestion.actors,second:secondCheck.suggestion.actors,scene:{id:scene.id,hex:scene.hex,participants:scene.participants.map(p=>({id:p.id,profileId:p.profileId,kind:p.kind}))},check:checked}));
 await gm.reload();await waitVttResume(gm);const persisted=await location();assert.equal(persisted.vttMaster.snapshot.recovery.battleScene.id,scene.id);assert.deepEqual(persisted.vttMaster.snapshot.recovery.battleScene.participants,scene.participants);
 await tab(guest,'battle');assert.equal(await field(guest).isVisible(),false);assert.deepEqual(errors,[]);
 console.log('PASS stable authored lair through encounter override and linked-scene reload; scene hex address, no explicit POI identity; no separate persistent lair actor relation asserted.');
}catch(e){console.error('BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,2500));process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
