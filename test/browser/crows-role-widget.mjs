import {joinPartyHero,leavePartyHero,activePartyHero} from './party-membership.mjs';
import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume,chooseClearCrowsWeather} from './vtt-start.mjs';
import {day,dayBtn,dayText,rolePane,roleField,roleSave,roleClose,selectRole,openEncounterNote,roleResults,roleDialog} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const contexts=await Promise.all([{viewport:{width:1363,height:936}}, {viewport:{width:390,height:844},hasTouch:true},{viewport:{width:1100,height:800}}].map(v=>browser.newContext(v)));
const relay=createVttLoopbackFixture({traceCommands:true});await Promise.all(contexts.map(c=>relay.attach(c)));
const [gm,p1,p2]=await Promise.all(contexts.map(c=>c.newPage())),pages=[gm,p1,p2],errors=[];
for(const p of pages){p.setDefaultTimeout(18000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(p,k)=>p.locator('[role=tab][data-vtt-tab="'+k+'"]').click();
const dialog=p=>p.getByRole('dialog',{name:'Отряд'});
const btn=(p,n)=>dialog(p).getByRole('button',{name:n,exact:true});
const openRolePane=async (p,name)=>{await tab(p,'hexcrawl');await rolePane(p,[name]);};
const role=roleField;
const waitValue=(p,n,v)=>role(p,n).locator('option[value='+v+']:checked').waitFor({state:'attached'});
const waitSaved=async p=>{await roleSave(p).waitFor({state:'detached'});await roleClose(p);};
const roleCommand=f=>{if(f.method!=='POST'||f.view!=='heroes')return false;try{const a=JSON.parse(f.body);return a.kind==='expedition'&&a.op==='crow-role';}catch{return false;}};
let stage='';
try{
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;fixture.map.biomeOverrideByHexKey={};
 fixture.map.roads=[{id:1,regionId:1,segments:[{from:{q:2,r:0},to:{q:1,r:0},kind:'road'},{from:{q:1,r:0},to:{q:0,r:0},kind:'road'}]}];fixture.counters.nextRoadId=2;fixture.map.rivers=[];fixture.map.crossings=[];
 await gm.goto(server.resolvedUrls.local[0]+'?lang=ru');await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'sync-road.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang','ru');
 await chooseClearCrowsWeather(gm);
 await Promise.all([p1.goto(invitation.href),p2.goto(invitation.href)]);await Promise.all([tab(p1,'characters'),tab(p2,'characters')]);for(const p of [p1,p2])await p.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
 stage='two independently owned heroes';
 const names=[];
 for(const p of [p1,p2]){
  await p.locator('.crow-create-toggle').click();await p.getByRole('button',{name:'Сгенерировать',exact:true}).click();const card=p.locator('[data-crow-hero-tab]').first();await card.waitFor();names.push((await card.innerText()).trim());
 }
 // Generators can independently choose the same name. The underlying card
 // IDs are distinct, but the test needs distinct human-facing selectors.
 if(names[0]===names[1]){
  await p2.locator('[data-section=about]').click();
  await p2.getByRole('button',{name:'Переименовать',exact:true}).click();
  const name=p2.getByRole('textbox',{name:'Изменить имя',exact:true});names[1]='Проверка Синк Два';await name.fill(names[1]);await name.press('Enter');await p2.locator('[data-crow-hero-tab]').filter({hasText:names[1]}).waitFor();
 }
 // Keep both the ordinary pet and transport lanes present in every run,
 // including the taller transport button that exposed desktop overflow.
 // Neither animal is ridden, so normal walking pace is unchanged.
 await tab(p1,'characters');await p1.getByRole('button',{name:names[0],exact:true}).click();await p1.locator('[data-section=pets]').click();
 const pet=p1.locator('.crow-pet-pane');await pet.getByRole('button',{name:'＋ Питомец'}).click();await pet.getByRole('combobox',{name:'Вид питомца'}).selectOption('cat');await pet.getByRole('textbox',{name:'Имя питомца'}).fill('Проверка виджета');await pet.getByRole('button',{name:'Добавить',exact:true}).click();await pet.locator('[data-crow-pet]').filter({hasText:'Проверка виджета'}).waitFor();
 await pet.getByRole('button',{name:'＋ Питомец'}).click();await pet.getByRole('combobox',{name:'Вид питомца'}).selectOption('riding-horse');await pet.getByRole('textbox',{name:'Имя питомца'}).fill('Проверка транспорта');await pet.getByRole('button',{name:'Добавить',exact:true}).click();await pet.locator('[data-crow-pet]').filter({hasText:'Проверка транспорта'}).waitFor();
 await tab(gm,'characters');for(const n of names)await gm.locator('[data-crow-hero-tab]').filter({hasText:n}).waitFor();
 // The guest's pet receipt alone does not mean the GM's polling view has
 // incorporated that revision. Observe the actual pet on the GM sheet
 // before issuing attendance commands, which reject stale revisions.
 await gm.getByRole('button',{name:names[0],exact:true}).click();await gm.locator('[data-section=pets]').click();
 await gm.locator('.crow-pet-pane [data-crow-pet]').filter({hasText:'Проверка виджета'}).waitFor();await gm.locator('.crow-pet-pane [data-crow-pet]').filter({hasText:'Проверка транспорта'}).waitFor();
 assert.equal(await p1.locator('[data-crow-hero-tab]').filter({hasText:names[1]}).count(),0);
 await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();
 for(const n of names){await joinPartyHero(dialog(gm),n);}

 await btn(gm,'Закрыть').click();
 stage='real tokens and role edit direct from map, no redundant member notice';
 const widget=p=>p.locator('.jr-crows-widget');
 const token=(p,n)=>widget(p).getByRole('button',{name:new RegExp('^'+n+' · ')});
 await Promise.all(pages.flatMap(p=>names.map(n=>token(p,n).waitFor())));
 await widget(gm).locator('[data-lane=gear].jr-transport-widget > button').first().waitFor();
 for(const p of pages){
   assert.equal(await widget(p).locator('.jr-role-token img').count(),2);
   assert.equal(await widget(p).locator('.jr-role-overflow').count(),0);
   assert.ok(await widget(p).locator('.jr-role-token img').evaluateAll(imgs=>imgs.every(x=>x.complete&&x.naturalWidth>0&&x.getAttribute('src').startsWith('/tokens/heroes/'))));
 }
 assert.ok(await token(p1,names[1]).isDisabled());assert.ok(await token(p2,names[0]).isDisabled());
 await Promise.all([tab(p1,'hexcrawl'),tab(p2,'hexcrawl')]);await p1.screenshot({path:'/tmp/crows-role-widget-guest-before.png'});await token(p1,names[0]).tap();
 await role(p1,names[0]).waitFor();await role(p1,names[0]).selectOption('supportAll');await roleSave(p1).click();await waitSaved(p1);
 await token(p2,names[1]).click();await role(p2,names[1]).waitFor();await selectRole(p2,names[1],'normalRoute');await waitSaved(p2);
 await widget(gm).getByRole('button',{name:names[0]+' · Помощник',exact:true}).waitFor();await widget(gm).getByRole('button',{name:names[1]+' · Проводник',exact:true}).waitFor();
 await widget(p1).getByRole('button',{name:names[1]+' · Проводник',exact:true}).waitFor();assert.equal(await role(p1,names[1]).count(),0,'foreign role details not rendered');
 await gm.locator('[data-party-widget]').click();assert.equal(await dialog(gm).locator('.jr-note').count(),0);assert.equal(await dialog(gm).getByRole('button',{name:'Отменить',exact:true}).count(),0);assert.equal(await dialog(gm).locator('.jr-group:not(.jr-base) h4').count(),0);assert.equal(await dialog(gm).locator('header .cr-trail').count(),1);assert.equal(await dialog(gm).locator('.cr-panel .cr-trail').count(),0);assert.equal(await dialog(gm).locator('.jr-party-shift').count(),0);assert.equal(await dialog(gm).locator('.jr-base').count(),0);
 await btn(gm,'Закрыть').click();
 for(const [w,h] of [[320,568],[390,844],[568,320],[1363,936]]){
   await gm.setViewportSize({width:w,height:h});
   // Layout/ResizeObserver must settle after switching between portrait,
   // landscape and desktop; measure the resulting real geometry.
   await gm.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const measure=await widget(gm).evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,scroll:e.scrollWidth,client:e.clientWidth,roles:[...e.querySelectorAll('.jr-role-token')].map(x=>{const b=x.getBoundingClientRect();return {w:b.width,h:b.height,hit:x.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}})}});
   console.log('WIDGET',w,h,JSON.stringify(measure));assert.ok(measure.h<=120&&measure.scroll<=measure.client+1);assert.ok(measure.roles.every(x=>x.w>=20&&x.h>=24&&x.hit));
   await gm.screenshot({path:'/tmp/crows-role-widget-'+w+'x'+h+'.png'});
 }
 stage='compact EN adjustment before rolls';
 await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();
 const adjust=day(gm).locator('.cp-en-adjust');
 await adjust.getByRole('button',{name:'Увеличить EN пути',exact:true}).click();
 await adjust.getByText('Поправка +1',{exact:true}).waitFor();await dayText(gm,'Вероятность встречи: 50%');
 await adjust.getByRole('button',{name:'Уменьшить EN пути',exact:true}).click();
 await adjust.getByText('Поправка +0',{exact:true}).waitFor();await dayText(gm,'Вероятность встречи: 40%');
 stage='ordinary movement resolves still-pending safe/risky roles automatically';
 await tab(gm,'hexcrawl');await clickVttNeighbor(p1,3);
 await gm.locator('[data-vtt-confirm]').waitFor();await gm.evaluate(()=>{window.__roleRandom=Math.random;Math.random=()=>.9});await gm.locator('[data-vtt-confirm]').click();
 await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});await gm.evaluate(()=>{Math.random=window.__roleRandom;delete window.__roleRandom});
 // The local GM authority does not traverse the guest relay; the actual one-click route result is the browser evidence, exact command/RNG identity is unit-tested.
 assert.equal(relay.commands.filter(c=>c.op==='crow-roles-all').length,0);
 await widget(gm).getByRole('button',{name:new RegExp('^'+names[0]+' · Помощник · (I|II|III)$')}).waitFor();
 await widget(gm).getByRole('button',{name:names[1]+' · Проводник · без броска',exact:true}).waitFor();
 await widget(p1).getByRole('button',{name:names[1]+' · Проводник',exact:true}).waitFor();
 await gm.screenshot({path:'/tmp/crows-role-widget-auto-result.png'});await dayBtn(gm,'Встречи').click();await dayText(gm,'Встречи в пути · 2/2');assert.equal(await adjust.count(),0);assert.equal(await day(gm).locator('.cp-check').filter({hasText:'Нет встречи'}).count(),2);assert.equal(await gm.locator('[data-party-decisions]').count(),0);assert.equal(await p1.locator('[data-party-decisions]').count(),0);await gm.locator('[data-party-widget]').click();assert.equal(await dialog(gm).locator('[data-party-decisions]').count(),0);await btn(gm,'Закрыть').click();
 stage='new day and manual own roll, preceding role visible';
 await dayBtn(gm,'Лагерь').click();await dayBtn(gm,'Только следующий день без отдыха').click();await dayBtn(gm,'Подтвердить следующий день').click();
 await widget(gm).getByRole('button',{name:names[0]+' · Без роли',exact:true}).waitFor();
 await widget(p1).getByRole('button',{name:names[0]+' · Без роли',exact:true}).waitFor();await token(p1,names[0]).click();await role(p1,names[0]).selectOption('supportAll');await roleSave(p1).click();await waitSaved(p1);
 await widget(p2).getByRole('button',{name:names[1]+' · Без роли',exact:true}).waitFor();await token(p2,names[1]).click();await selectRole(p2,names[1],'shortcut');await token(p2,names[1]).click();
 const blocked=roleDialog(p2).getByRole('button',{name:'Сначала проверка: '+names[0],exact:true});await blocked.waitFor();assert.ok(await blocked.isDisabled());
 await widget(p1).getByRole('button',{name:names[1]+' · Проводник',exact:true}).waitFor();await token(p1,names[0]).click();const roll=roleDialog(p1).getByRole('button',{name:'Проверить роль',exact:true});await roll.click();await roll.waitFor({state:'detached'});await roleClose(p1);
 await roleDialog(p2).getByRole('button',{name:'Проверить роль',exact:true}).waitFor();await roleClose(p2);
 stage='automatic lost outcome retains actual position and proposal';
 await clickVttNeighbor(p2,3);await gm.locator('[data-vtt-confirm]').waitFor();
 await gm.evaluate(()=>{window.__roleRandom=Math.random;Math.random=()=>0});await gm.locator('[data-vtt-confirm]').click();
 await gm.getByText('Проводник потерял путь.',{exact:false}).first().waitFor();
 await gm.evaluate(()=>{Math.random=window.__roleRandom;delete window.__roleRandom});
 assert.equal(await gm.locator('[data-vtt-party="1,0"]').count(),1);await widget(gm).getByRole('button',{name:names[1]+' · Проводник · I',exact:true}).waitFor();
 assert.equal(await p2.getByText('Проводник потерял путь.',{exact:false}).count(),0);
 await widget(p2).getByRole('button',{name:names[1]+' · Проводник · проверено',exact:true}).waitFor();
 const badge=widget(gm).locator('[data-party-decision=encounters]');await badge.nth(1).waitFor();assert.equal(await badge.count(),2);await widget(gm).locator('[data-party-decision=route]').waitFor();assert.equal(await p1.locator('[data-party-decisions]').count(),0);assert.equal(await p2.locator('[data-party-decisions]').count(),0);
 for(const [w,h] of [[320,568],[390,844],[568,320],[1363,936]]){
  await gm.setViewportSize({width:w,height:h});
  const m=await widget(gm).evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,scroll:e.scrollWidth,client:e.clientWidth,buttons:[...e.querySelectorAll('.jr-decision,.jr-role-token')].map(x=>{const b=x.getBoundingClientRect();return {w:b.width,h:b.height,hit:x.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}})}});
  assert.ok(m.scroll<=m.client+1);assert.ok(m.buttons.every(x=>x.w>=24&&x.h>=24&&x.hit));console.log('PENDING WIDGET',w,h,JSON.stringify(m));
  await gm.screenshot({path:'/tmp/crows-daily-decision-'+w+'x'+h+'.png'});
 }
 await widget(gm).locator('[data-party-decision=route]').click();await gm.waitForFunction(()=>document.activeElement?.hasAttribute('data-crow-lost-route'));
 await gm.locator('[data-party-widget]').click();const expanded=dialog(gm).locator('[data-party-decision=encounters]');await expanded.nth(1).waitFor();assert.equal(await expanded.count(),2);assert.equal(await expanded.first().getByText('Чудовище',{exact:true}).count(),1);await gm.screenshot({path:'/tmp/crows-daily-decision-expanded.png'});await expanded.nth(1).getByRole('button').click();await dialog(gm).waitFor({state:'hidden'});await gm.waitForFunction(()=>document.activeElement?.getAttribute('data-crow-pending-check')==='travel');
 await dayBtn(gm,'Роли').click();await badge.first().getByRole('button').click();await gm.waitForFunction(()=>document.activeElement?.getAttribute('data-crow-pending-check')==='travel');
 await gm.screenshot({path:'/tmp/crows-role-widget-lost.png'});await dayText(gm,'Встречи в пути · 2/2');const planned=(await day(gm).locator('.cp-check').allTextContents()).join('\n');assert.match(planned,/Запланировано на сегодня/);await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();assert.equal((await day(gm).locator('.cp-check').allTextContents()).join('\n'),planned);await badge.nth(1).waitFor();assert.equal(await badge.count(),2);
 await gm.locator('[data-hexcrawl-local-tab=movement]').click();await gm.locator('[data-crow-lost-override-toggle]').click();await gm.locator('[data-crow-lost-next-hex="0,0"]').waitFor({state:'attached'});const lostHex=gm.locator('polygon.hex[data-hex-key="0,0"]:not(.candidate)');await lostHex.scrollIntoViewIfNeeded();const lostBox=await lostHex.boundingBox();assert.ok(lostBox);await gm.mouse.click(lostBox.x+lostBox.width/2,lostBox.y+lostBox.height/2);await gm.locator('[data-crow-lost-override]').click();await gm.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});await dayBtn(gm,'Встречи').click();const check=day(gm).locator('.cp-check');await check.first().getByRole('button',{name:'Отменить встречу',exact:true}).click();await check.first().getByText('Мастер отменил встречу',{exact:true}).waitFor();await badge.nth(1).waitFor({state:'detached'});assert.equal(await badge.count(),1);await openEncounterNote(check.nth(1));await check.nth(1).getByRole('textbox',{name:'Решение мастера'}).fill('Обошли стороной');await check.nth(1).getByRole('button',{name:'Встреча разыграна',exact:true}).click();await check.nth(1).getByText('Место встречи: 0,0',{exact:true}).waitFor();await badge.first().waitFor({state:'detached'});assert.equal(await gm.locator('[data-party-decisions]').count(),0);
 assert.equal(relay.commands.filter(c=>c.op==='crow-role-roll'&&c.status===200).length,1);assert.equal(relay.commands.filter(c=>c.op==='crow-roles-all').length,0);
 stage='late independent role assignment after another player has rolled';
 await dayBtn(gm,'Лагерь').click();await dayBtn(gm,'Только следующий день без отдыха').click();await dayBtn(gm,'Подтвердить следующий день').click();
 await widget(p1).getByRole('button',{name:names[0]+' · Без роли',exact:true}).waitFor();await token(p1,names[0]).click();await selectRole(p1,names[0],'treasure');await token(p1,names[0]).click();
 await roleDialog(p1).getByRole('button',{name:'Проверить роль',exact:true}).click();
 await widget(gm).getByRole('button',{name:new RegExp('^'+names[0]+' · Разведчик · (I|II|III)$')}).waitFor();
 const committed=(await token(gm,names[0]).innerText());
 await token(p2,names[1]).click();await role(p2,names[1]).waitFor();await selectRole(p2,names[1],'hunt');
 await widget(gm).getByRole('button',{name:names[1]+' · Следопыт',exact:true}).waitFor();
 // GM may still change this unrolled role, but cannot change the first actor.
 await token(gm,names[1]).click();await role(gm,names[1]).waitFor();await selectRole(gm,names[1],'forage');
 await token(gm,names[0]).click();assert.equal(await role(gm,names[0]).count(),0);await roleClose(gm);
 assert.equal(await token(gm,names[0]).innerText(),committed);
 assert.deepEqual(errors,[]);console.log('PASS direct role token, public group only, auto safe/risky one movement, manual roll and Lost GM decision, no membership toast; controlled transport.');
}catch(e){console.error('BLOCKED',stage,e.message,JSON.stringify(relay.commands.filter(c=>c.op==='crow-role'||c.op==='crow-role-roll')));console.error((await gm.locator('body').innerText()).slice(0,2000));console.error((await p1.locator('body').innerText()).slice(0,1500));await gm.screenshot({path:'/tmp/crows-role-widget-error.png'}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
