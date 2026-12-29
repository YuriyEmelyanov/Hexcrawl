import assert from 'node:assert/strict';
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
const errors=[];for(const p of [gm,guest]){p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));}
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
try{
 const origin=server.resolvedUrls.local[0]+'?lang=ru';
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.goto(origin);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'encounter-link.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang','ru');
 // Starting weather is random in a real new room. Choose clear weather
 // explicitly for this two-move encounter fixture, not a random day with
 // zero remaining travel. Weather limits are covered by crows-weather-roles.
 const weather=gm.locator('summary[data-vtt-weather]').first();
 await weather.click();await gm.getByRole('combobox',{name:'Выбрать погоду'}).selectOption('clear');
 await gm.locator('summary[data-vtt-weather][aria-label=Ясно]').waitFor();await weather.click();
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
 // The GM can resolve a planned encounter slot before travel. The first
 // movement rolls any remaining slot automatically; seed the authority dice
 // before it, not after an encounter has already been generated.
 stage='skip empty planned encounter slot';
 await dayBtn(gm,'Встречи').click();
 await dayBtn(gm,'Пропустить (решение мастера)').click();await dayText(gm,'Пропущено мастером');await dayBtn(gm,'Роли').click();await dayText(gm,'Свежая пища: 1');await dayBtn(gm,'Встречи').click();
 assert.equal(await dayBtn(gm,'Подготовить бой').count(),0,'no composition: no link button');
 stage='player movement and automatic encounter';
 await gm.evaluate(()=>{window.__encRandom=Math.random;Math.random=()=>.1;});
 await clickVttNeighbor(guest,3);await gm.getByRole('button',{name:/Подтвердить ход|Confirm move/}).click();await waitPos(gm,'1,0');
 await dayBtn(gm,'Встречи').click();
 const check=day(gm).locator('.cp-check').filter({has:gm.locator('p').filter({hasText:/×/})}).first();await check.locator('p').filter({hasText:/×/}).waitFor();
 await gm.evaluate(()=>{Math.random=window.__encRandom;delete window.__encRandom;});
 const roll=await check.innerText();console.log('ROLLED',roll);
 const match=(await check.locator('p').filter({hasText:/×/}).innerText()).match(/^(\d+) × (.+?) ·/);assert.ok(match,roll);
 const count=Number(match[1]),actor=match[2];assert.ok(count>1,roll);
 stage='prepare private battle';
 await dayBtn(gm,'Подготовить бой').click();await field(gm).waitFor();await status(gm).waitFor();
 assert.equal(await status(gm).getAttribute('aria-pressed'),'false');
 const foeReserves=portraits(gm).filter({has:gm.getByRole('button',{name:actor,exact:true})});
 assert.equal(await foeReserves.count(),count);assert.equal(await portraits(gm).count(),count+1);
 assert.equal(await portraits(gm).filter({has:gm.getByRole('button',{name:hero,exact:true})}).count(),1);
 assert.equal(await portraits(gm).locator('xpath=self::*[@data-reserve]').count(),count+1);
 const ids=await portraits(gm).evaluateAll(nodes=>nodes.map(el=>el.dataset.battleParticipant));
 await tab(guest,'battle');assert.equal(await field(guest).isVisible(),false,'paused preparation not visible to guest');
 stage='repeated link press';
 await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();await dayBtn(gm,'Открыть связанный бой').click();await field(gm).waitFor();
 assert.deepEqual(await portraits(gm).evaluateAll(nodes=>nodes.map(el=>el.dataset.battleParticipant)),ids);
 stage='linked scene after master reload';await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();await dayBtn(gm,'Открыть связанный бой').click();await field(gm).waitFor();assert.deepEqual(await portraits(gm).evaluateAll(nodes=>nodes.map(el=>el.dataset.battleParticipant)),ids);
 assert.equal(await status(gm).getAttribute('aria-pressed'),'false');
 stage='GM places tokens and changes stamina';
 const bounds=await field(gm).boundingBox();
 const place=async(id,x,y)=>{const entry=gm.locator('.battle-scene-actor-strip [data-battle-participant="'+id+'"] button');await entry.dragTo(field(gm),{targetPosition:{x:Math.round(bounds.width*x),y:Math.round(bounds.height*y)}});await field(gm).locator('[data-battle-token="'+id+'"]').waitFor();};
 await place(ids[0],.25,.25);for(let n=1;n<ids.length;n++)await place(ids[n],.65,.18+n*.15);
 await token(gm,hero).click();const stamina=gm.locator('.battle-field-quick button[data-battle-edit-value=hero-stamina]');await stamina.waitFor();
 const before=Number(await stamina.innerText()),after=Math.max(1,before-2);await stamina.click();const edit=gm.locator('.battle-field-quick input[data-battle-edit-value=hero-stamina]');await edit.fill(String(after));await edit.press('Enter');await gm.waitForFunction(v=>document.querySelector('button[data-battle-edit-value=hero-stamina]')?.textContent===String(v),after);
 stage='GM share and actual player action';
 await status(gm).click();await gm.locator('[data-battle-share][aria-pressed=true]').waitFor();await tab(guest,'battle');await token(guest,hero).waitFor();assert.equal(await token(guest,actor).count(),count);
 await token(guest,hero).tap();await guest.waitForFunction(v=>document.querySelector('button[data-battle-edit-value=hero-stamina]')?.textContent===String(v),after);
 await guest.getByRole('button',{name:'Рукопашная атака',exact:true}).tap();await tab(gm,'chat');await tab(guest,'chat');
 for(const p of [gm,guest])await p.locator('.vtt-chat li').filter({hasText:'Рукопашная атака'}).waitFor();
 stage='return and camp';
 await tab(gm,'battle');await status(gm).click();await tab(guest,'battle');await field(guest).waitFor({state:'hidden'});await tab(gm,'hexcrawl');await tab(guest,'hexcrawl');
 await clickVttNeighbor(guest,0);await gm.getByRole('button',{name:/Подтвердить ход|Confirm move/}).click();await waitPos(gm,'2,0');
 await dayBtn(gm,'Встречи').click();await openEncounterNote(day(gm));await day(gm).getByRole('textbox',{name:'Решение мастера'}).fill('Герой вернулся; противники не преследуют.');await dayBtn(gm,'Встреча разыграна').click();
 await requestRest(gm);await campConditions(gm);await setCheckbox(gm,'В Миазме',false);await campChecks(gm);await dayBtn(gm,'Отключить все').click();
 // No camp roll is required before confirmation; the plan and debit summary
 // are visible before start and recovery is verified on the live guest sheet.
 assert.equal(await day(gm).locator('.cp-check').count(),0);
 await dayBtn(gm,'Подтвердить отдых').click();await dayText(gm,'Предыдущий отдых: 1');
 await tab(guest,'characters');if(await guest.locator('[data-section=sheet]').isVisible()&&!await guest.locator('[data-crow-field="crow.stamina"]').isVisible())await guest.locator('[data-section=sheet]').click();
 await guest.waitForFunction(v=>Number(document.querySelector('[data-crow-field="crow.stamina"]')?.value)===v,before);
 assert.deepEqual(errors,[]);console.log('PASS rolled exact composition, GM-only prepared scene, replay and reload stable IDs, share/player action, return, camp recovery; controlled transport.');
}catch(e){console.error('BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,2500));console.error((await guest.locator('body').innerText()).slice(0,2500));process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
