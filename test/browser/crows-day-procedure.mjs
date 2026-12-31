import {joinPartyHero,leavePartyHero,activePartyHero} from './party-membership.mjs';
import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {day,dayBtn,dayText,rolePane,roleField,roleSave,roleClose,selectRole,openEncounterNote,requestRest,campConditions,campChecks,setCheckbox} from './crows-day-ui.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';
const server=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const contexts=await Promise.all([{viewport:{width:1363,height:936}},{viewport:{width:390,height:844},hasTouch:true,isMobile:true}].map(v=>browser.newContext(v)));
const relay=createVttLoopbackFixture();await Promise.all(contexts.map(c=>relay.attach(c)));
const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
const errors=[];for(const p of [gm,guest]){p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(p,k)=>p.locator('[role=tab][data-vtt-tab="'+k+'"]').click();
const dialog=p=>p.getByRole('dialog',{name:'Отряд'});
const btn=(p,name)=>dialog(p).getByRole('button',{name,exact:true});
const waitText=(p,s)=>dialog(p).getByText(s,{exact:false}).first().waitFor();
let stage='';
try{
 const origin=server.resolvedUrls.local[0]+'?lang=ru';
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.goto(origin);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'day-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang','ru');
 await guest.goto(invitation.href);await tab(guest,'characters');
 await guest.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
 stage='guest generates a hero';
 await guest.locator('.crow-create-toggle').click();await guest.getByRole('button',{name:'Сгенерировать',exact:true}).click();
 const guestCard=guest.locator('[data-crow-hero-tab]').first();await guestCard.waitFor();const hero=(await guestCard.innerText()).trim();
 await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:hero}).waitFor();
 stage='master adds to party';
 await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();await joinPartyHero(dialog(gm),hero);
 await btn(gm,'Закрыть').click();
 stage='guest role assignment via own sheet permission';
 await tab(guest,'hexcrawl');await rolePane(guest,[hero]);await selectRole(guest,hero,'forage');await roleClose(guest);
 stage='GM roles and encounters';
 await rolePane(gm,[hero]);await roleField(gm,hero).locator('option:checked').filter({hasText:'Собирать пищу'}).waitFor({state:'attached'});await roleClose(gm);await dayBtn(gm,'Роли').click();
 await dayText(gm,'1 рацион');assert.equal(await day(gm).locator('.cp-roll-role').count(),0);await dayBtn(gm,'Встречи').click();
 assert.equal(await dayBtn(gm,'Бросить').count(),1,'one equivalent visible encounter roll');const contextualRoll=day(gm).locator('[data-party-panel-status] [data-party-context-encounter-roll] > button');assert.equal(await day(gm).locator('[data-crow-travel-roll]').isVisible(),!await contextualRoll.isVisible(),'raw roll remains exactly when contextual equivalent is absent');assert.ok(await dayBtn(gm,'Пропустить (решение мастера)').isVisible(),'skip remains');await dayBtn(gm,'Бросить').click();await day(gm).locator('.cp-check').first().waitFor();await dayBtn(gm,'Роли').click();await dayText(gm,'Свежая пища: 1');await dayBtn(gm,'Встречи').click();
 await day(gm).getByText(/Встречи в пути · 2\/2/).waitFor();
 for(const check of await day(gm).locator('.cp-check').all()){
  if(await check.locator('[data-crow-pending-check]').count())continue;
  if(await check.getAttribute('data-crow-pending-check')){await openEncounterNote(check);await check.getByRole('textbox',{name:'Решение мастера'}).fill('Обошли стороной');await check.getByRole('button',{name:'Встреча разыграна',exact:true}).click();}
 }
 assert.equal(await dayBtn(gm,'Бросить').count(),0,'one action completes all daily checks');
 stage='guest requests; inspect plan; cancel';
 await dayBtn(guest,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();await dayText(guest,'Заявка на отдых отправлена');await gm.locator('[data-party-decision=rest-request]').waitFor();assert.equal(await guest.locator('[data-party-decisions]').count(),0);assert.equal(await gm.locator('[data-party-camp]').count(),0);assert.equal(await guest.locator('[data-party-camp]').count(),0);assert.equal(await day(gm).locator('.cp-check').count(),0,'no camp outcome in draft');assert.equal(await gm.locator('dialog.jr-dialog[open]').count(),0);
 await dayBtn(guest,'Отменить заявку').click();await dayBtn(gm,'Разбить лагерь').waitFor();await gm.locator('[data-party-decision=rest-request]').waitFor({state:'detached'});
 stage='real interruption after an automatic encounter';
 await requestRest(gm);await campConditions(gm);await setCheckbox(gm,'В Миазме',false);await campChecks(gm);
 const confirm=dayBtn(gm,'Подтвердить отдых');assert.equal(await confirm.isEnabled(),true,'no manual camp roll needed');
 await gm.evaluate(()=>{window.__r4CampRandom=Math.random;Math.random=()=>.1;});await confirm.click();await dayText(gm,'Событие остановило отдых');await gm.locator('[data-party-camp=event]').filter({hasText:'Лагерь'}).waitFor();await guest.locator('[data-party-camp=event]').filter({hasText:'Лагерь'}).waitFor();await gm.locator('[data-party-decision=camp]').getByText('1',{exact:true}).waitFor();assert.equal(await guest.locator('[data-party-decisions]').count(),0);await gm.locator('[data-party-decision=camp]').click();await gm.waitForFunction(()=>['camp','shelter'].includes(document.activeElement?.getAttribute('data-crow-pending-check')));
 await gm.evaluate(()=>{Math.random=window.__r4CampRandom;delete window.__r4CampRandom;});
 assert.equal(await confirm.count(),0,'not a second confirmation');
 await dayBtn(gm,'Прервать отдых').click();await gm.locator('[data-crow-rest-interrupted]').waitFor();await gm.locator('[data-party-camp]').waitFor({state:'detached'});await guest.locator('[data-party-camp]').waitFor({state:'detached'});assert.equal(await gm.locator('[data-party-decisions]').count(),0);assert.equal(await dayBtn(gm,'Лагерь').count(),1,'interrupted rest action does not duplicate Camp navigation');await dayBtn(gm,'Открыть подготовку отдыха').click();
 stage='one confirmation succeeds after optional plan override';
 await requestRest(gm);await campConditions(gm);await setCheckbox(gm,'В Миазме',false);await campChecks(gm);await dayBtn(gm,'Отключить все').click();
 await gm.screenshot({path:'/tmp/crows-day-camp-desktop.png'});
 await gm.setViewportSize({width:390,height:844});await gm.screenshot({path:'/tmp/crows-day-camp-mobile.png'});assert.equal(await day(gm).evaluate(d=>d.scrollWidth<=d.clientWidth+1),true);
 await confirm.click();await dayText(gm,'Предыдущий отдых: 1');
 stage='reload, no replay';
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Лагерь').click();await dayText(gm,'Предыдущий отдых: 1');assert.equal(await confirm.count(),0,'no duplicate confirmation after completing day');
 assert.deepEqual(errors,[]);console.log('PASS guest role, authoritative role resolution, encounter roll/skip, camp interruption, confirmed camp, F5 no double-charge, mobile fit; controlled transport.');
}catch(e){console.error('BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,2000));console.error((await guest.locator('body').innerText()).slice(0,2000));await gm.screenshot({path:'/tmp/crows-day-error.png'}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
