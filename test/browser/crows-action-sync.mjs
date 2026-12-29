import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume,chooseClearCrowsWeather} from './vtt-start.mjs';
import {day,dayBtn,dayText,rolePane,roleField,roleSave,roleClose,selectRole} from './crows-day-ui.mjs';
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
const waitValue=async(p,n,v)=>{await rolePane(p,[n]);await role(p,n).locator('option[value='+v+']:checked').waitFor({state:'attached'});};
const waitSaved=async p=>{await roleSave(p).waitFor({state:'detached'});};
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
 await tab(gm,'characters');for(const n of names)await gm.locator('[data-crow-hero-tab]').filter({hasText:n}).waitFor();
 assert.equal(await p1.locator('[data-crow-hero-tab]').filter({hasText:names[1]}).count(),0);
 await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();
 for(const n of names){await dialog(gm).getByRole('button',{name:new RegExp(n+' (взять|в отряд|take)','i')}).click();await dialog(gm).getByRole('button',{name:new RegExp(n+' (на базу|оставить|leave)','i')}).waitFor();}
 await btn(gm,'Закрыть').click();
 await Promise.all([openRolePane(p1,names[0]),openRolePane(p2,names[1])]);
 stage='10 role submissions, two concurrent distinct owners per round';
 const rounds=[['normalRoute','forage'],['scoutDanger','supportAll'],['normalRoute','forage'],['scoutDanger','supportAll'],['normalRoute','supportMiasma']];
 for(const [i,[first,second]] of rounds.entries()){
  await Promise.all([rolePane(p1,[names[0]]),rolePane(p2,[names[1]])]);
  if(i<rounds.length-1){
   const paired=relay.pairNextRequests(roleCommand);
   await Promise.all([selectRole(p1,names[0],first),selectRole(p2,names[1],second),paired]);
  }else{
   // Reproduce the actual double-stale ordering seen in CI: the first
   // accepted rebase snapshot can itself become stale before the retry.
   // Both writes are the real UI submissions; only delivery is delayed.
   await roleClose(gm);await dayBtn(gm,'Встречи').click();
   const firstRole=f=>roleCommand(f)&&JSON.parse(f.body).task===first;
   const before=relay.commands.length,held=relay.holdNextRequest(firstRole);
   const selecting=selectRole(p1,names[0],first);selecting.catch(()=>{});
   await held.arrived;
   await dayBtn(gm,'Увеличить EN пути').click();await day(gm).getByText('Поправка +1',{exact:true}).waitFor();
   const retry=relay.holdNextRequest(firstRole);held.release();await retry.arrived;
   // The GM's inline correction must survive the final unrelated role
   // submission, even when its wire revision was captured before that write.
   // The static GM uses a local Request, rather than an RTC packet. Hold
   // only its real adjustment body before the host reads it; do not mock
   // the response or alter the submitted command/revision.
   await gm.evaluate(()=>{
    const NativeRequest=window.Request;
    const race=window.__adjustRace={attempts:[],release:null,restore:()=>{window.Request=NativeRequest;}};
    window.Request=new Proxy(NativeRequest,{construct(Target,args){
     const [input,init]=args;let action;try{action=JSON.parse(init?.body);}catch{}
     if(action?.kind==='expedition'&&action.op==='crow-adjust'&&action.field==='adjustTravel'&&action.value===0){
      race.attempts.push(action.revision);
      if(race.attempts.length===1){const bytes=new TextEncoder().encode(init.body);const body=new ReadableStream({start(controller){race.release=()=>{controller.enqueue(bytes);controller.close();};}});return new Target(input,{...init,body,duplex:'half'});}
     }
     return new Target(...args);
    }});
   });
   try{
    await selectRole(p2,names[1],second);
    await dayBtn(gm,'Уменьшить EN пути').click();await gm.waitForFunction(()=>typeof window.__adjustRace.release==='function');
   }finally{retry.release();}
   try{await selecting;}finally{await gm.evaluate(()=>window.__adjustRace.release?.());}
   const attempt=relay.commands.slice(before).filter(c=>c.op==='crow-role'&&c.task===first);
   assert.deepEqual(attempt.map(c=>c.status),[409,409,200],'two definitive stale replies then exactly one accepted assignment');
   assert.ok(attempt[0].revision<attempt[1].revision&&attempt[1].revision<attempt[2].revision);
   console.log('Forced double stale role:',attempt.map(c=>[c.revision,c.status]));
   await day(gm).getByText('Поправка +0',{exact:true}).waitFor();
   const adjusted=await gm.evaluate(()=>{window.__adjustRace.restore();return window.__adjustRace.attempts;});assert.equal(adjusted.length,2,'GM adjustment rebased exactly once');assert.ok(adjusted[1]>adjusted[0]);console.log('Forced stale GM adjustment:',adjusted);
  }
  await Promise.all([waitSaved(p1),waitSaved(p2)]);
  await waitValue(gm,names[0],first);await waitValue(gm,names[1],second);
  assert.equal(await roleSave(gm).count(),0,'GM is reading authoritative assignments, not a local draft');
  console.log('Both own roles saved after concurrent writes: round',i+1,first,second);
 }
 const rolePosts=relay.commands.filter(c=>c.op==='crow-role');
 assert.equal(rolePosts.filter(c=>c.status===200).length,10,'ten logical operations accepted exactly once each');
 assert.ok(rolePosts.some(c=>c.status===409),'the test must actually exercise a stale revision');
 stage='conflicting guide remains rejected';
 await rolePane(p2,[names[1]]);await role(p2,names[1]).selectOption('normalRoute');
 await dialog(p2).getByRole('status').filter({hasText:'Роль не сохранена'}).waitFor();
 await waitValue(gm,names[0],'normalRoute');await waitValue(gm,names[1],'supportMiasma');
 await Promise.all([roleClose(gm),roleClose(p1),roleClose(p2)]);await tab(gm,'hexcrawl');await dayBtn(gm,'Роли').click();console.log('Concurrent retry did not weaken uniqueness: conflicting second guide rejected.');
 stage='route stale from a real unrelated GM role command';
 const routeCommand=f=>{if(f.method!=='POST'||f.view!=='')return false;try{return JSON.parse(f.body).kind==='propose-route';}catch{return false;}};
 const hold=relay.holdNextRequest(routeCommand);
 await clickVttNeighbor(p1,3);await hold.arrived;
 // Actual user-generated movement is waiting in the test transport while
 // the master commits an encounter adjustment. Thus its first wire revision is stale
 // without any change to the original direction or room basis.
 await dayBtn(gm,'Встречи').click();await dayBtn(gm,'Увеличить EN пути').click();await day(gm).getByText('Поправка +1',{exact:true}).waitFor();
 hold.release();
 const waitGuest=async(g,key,steps)=>g.waitForFunction(({key,steps})=>document.querySelector('#position')?.value===key&&
     document.body.innerText.includes('Пройдено '+steps)&&document.querySelector('#map')?.getAttribute('aria-busy')==='false',{key,steps});
 const confirmMove=async(key,steps,guests=[p1,p2])=>{
   const confirm=gm.getByRole('button',{name:'Подтвердить ход',exact:true});await confirm.waitFor();
   await confirm.click();await gm.locator('[data-vtt-party="'+key+'"]').waitFor({state:'attached'});
   await Promise.all(guests.map(g=>waitGuest(g,key,steps)));
 };
 await confirmMove('1,0',1);await dayBtn(gm,'Роли').click();await day(gm).locator('.cp-summary').filter({hasText:'Поправка проводника +1'}).waitFor();
 const firstMove=relay.commands.filter(c=>c.kind==='propose-route');
 assert.deepEqual(firstMove.map(c=>c.status),[409,200],'unchanged held route rebased once after actual stale wire rejection');
 assert.equal(firstMove[0].routeBasis,firstMove[1].routeBasis);
 assert.ok(firstMove[1].revision>firstMove[0].revision);
 console.log('Forced route race: stale 409, safe retry 200, single confirmation.');
 stage='stale movement across an actual position change must not rebase';
 const stale=relay.holdNextRequest(routeCommand);await clickVttNeighbor(p1,3);await stale.arrived;
 // A different guest moves the party before the held original proposal
 // reaches the host. A retry would apply the old click to the new hex.
 await clickVttNeighbor(p2,3);await confirmMove('0,0',2,[p2]);stale.release();
 await p1.locator('#progress').filter({hasText:'Маршрут изменился'}).waitFor({state:'attached'});
 await waitGuest(p1,'0,0',2);
 assert.equal(relay.commands.filter(c=>c.kind==='propose-route').length,4,'no retry after the actual physical origin changed');
 console.log('Forced outdated move: stale 409 after a confirmed relocation; no replay, guest informed.');
 stage='immediately propose next legal move after confirmed position';
 await clickVttNeighbor(p1,0);await confirmMove('1,0',3);await clickVttNeighbor(p2,0);await confirmMove('2,0',4);
 const moves=relay.commands.filter(c=>c.kind==='propose-route');
 assert.equal(moves.filter(c=>c.status===200).length,4,'each requested proposal accepted exactly once');
 assert.equal(moves.filter(c=>c.status===409).length,2,'stale same-basis and stale changed-basis cases both exercised');

 stage='reload same room and verify four actual moves and private hero ownership';
 await Promise.all([gm.reload(),p1.reload(),p2.reload()]);await waitVttResume(gm);
 await gm.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
 await Promise.all([p1,p2].map(g=>g.waitForFunction(()=>document.querySelector('#position')?.value==='2,0'&&document.body.innerText.includes('Пройдено 4'))));
 await Promise.all([tab(p1,'characters'),tab(p2,'characters')]);
 await p1.locator('[data-crow-hero-tab]').filter({hasText:names[0]}).waitFor();await p2.locator('[data-crow-hero-tab]').filter({hasText:names[1]}).waitFor();
 assert.equal(await p1.locator('[data-crow-hero-tab]').filter({hasText:names[1]}).count(),0);
 assert.equal(await p2.locator('[data-crow-hero-tab]').filter({hasText:names[0]}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS 10 authoritative role actions,',rolePosts.filter(c=>c.status===409).length,'stale-revision replies; 4 guest proposals confirmed,',moves.filter(c=>c.status===409).length,'stale-revision replies. No sleeps, two independent Chromium guest contexts, F5, simulated RTC/relay.');
}catch(e){console.error('FAILED',stage,e.stack);console.error(JSON.stringify(relay.commands));for(const p of pages)console.error((await p.locator('body').innerText()).slice(0,2500));process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
