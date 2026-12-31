import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {readFile} from 'node:fs/promises';

const map=regionFixture();const home='poi:1:2,0';map.map.crowsSettlements={starterGranted:true,byPoi:{[home]:{home:true,prosperity:0,buildings:[{type:'beacon',level:1},{type:'shop',level:1}]}}};
const {gm,guests:[guest],errors,relay,close}=await freshR4({map,guestCount:1});
let extraContext;
const cycle=gm.locator('[data-vtt-village-cycle]');
const date=gm.locator('[data-vtt-calendar] button').filter({hasText:/\d/}).first();
const editor=gm.locator('.vtt-calendar-editor');
const box=(name)=>editor.getByRole('textbox',{name,exact:true});
const save=()=>editor.getByRole('button',{name:'Сохранить',exact:true}).click();
const digits=n=>String(n);
try{
 assert.equal(await gm.locator('[data-calendar-advance-20]').count(),0);
 await cycle.locator('[data-vtt-cycle-progress]').getByText('0/20',{exact:true}).waitFor();
 assert.equal(await guest.locator('[data-vtt-village-cycle]').count(),0);
 const unchanged=await date.innerText();
 // Reproduce the actual stale room write with a second guest registration.
 // Delay only the original, unmodified GM request body and the real guest
 // registration; neither the request revision nor any response is forged.
 await tab(gm,'settings');const invitation=await gm.getByRole('link',{name:'Ссылка игроков'}).getAttribute('href');await tab(gm,'hexcrawl');
 extraContext=await gm.context().browser().newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await relay.attach(extraContext);
 const extra=await extraContext.newPage();extra.setDefaultTimeout(18000);extra.on('pageerror',error=>errors.push(error.message));
 const matchesRegister=fields=>{try{return fields.method==='POST'&&JSON.parse(fields.body??'{}').kind==='register-hero-player'}catch{return false}};
 const held=relay.holdNextRequest(matchesRegister);
 try{
  await extra.goto(invitation);await tab(extra,'characters');await held.arrived;
  await gm.evaluate(()=>{
   const NativeRequest=window.Request;const race=window.__cycleRace={attempts:[],release:null,restore:()=>{window.Request=NativeRequest;}};
   window.Request=new Proxy(NativeRequest,{construct(Target,args){
    const [input,init]=args;let action;try{action=JSON.parse(init?.body);}catch{}
    if(action?.kind==='adjust-village-cycle'&&action.delta===1){
     race.attempts.push(action.revision);
     if(race.attempts.length===1){const bytes=new TextEncoder().encode(init.body);const body=new ReadableStream({start(controller){race.release=()=>{controller.enqueue(bytes);controller.close();};}});return new Target(input,{...init,body,duplex:'half'});}
    }
    return new Target(...args);
   }});
  });
  await cycle.locator('[data-vtt-cycle-adjust="1"]').click();await gm.waitForFunction(()=>typeof window.__cycleRace.release==='function');
  held.release();await extra.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
 }finally{
  held.release();await gm.evaluate(()=>window.__cycleRace?.release?.());
 }
 await cycle.locator('[data-vtt-cycle-progress]').getByText('1/20',{exact:true}).waitFor();
 const attempts=await gm.evaluate(()=>{window.__cycleRace.restore();return window.__cycleRace.attempts;});
 assert.equal(attempts.length,2,'stale cycle correction rebases exactly once');assert.ok(attempts[1]>attempts[0]);
 assert.equal(await date.innerText(),unchanged);
 console.log('PASS real guest registration stale +1 correction',attempts);
 await extraContext.close();extraContext=undefined;
 for(let i=2;i<=4;i++){await cycle.locator('[data-vtt-cycle-adjust="1"]').click();await cycle.locator('[data-vtt-cycle-progress]').getByText(i+'/20',{exact:true}).waitFor();}
 assert.equal(await date.innerText(),unchanged);
 await gm.reload();await waitVttResume(gm);await cycle.locator('[data-vtt-cycle-progress]').getByText('4/20',{exact:true}).waitFor();
 for(let i=3;i>=0;i--){await cycle.locator('[data-vtt-cycle-adjust="-1"]').click();await cycle.locator('[data-vtt-cycle-progress]').getByText(i+'/20',{exact:true}).waitFor();}
 assert.equal(await date.innerText(),unchanged);assert.equal(await guest.locator('[data-vtt-cycle-adjust]').count(),0);

 // Show year for a deterministic 20-day test even at year boundaries.
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');
 const toggle=gm.locator('.vtt-calendar-settings').getByRole('checkbox',{name:'Год',exact:true});
 if(!await toggle.isChecked())await toggle.check();
 await toggle.and(gm.locator('input:enabled:checked')).waitFor();
 const showTime=gm.locator('.vtt-calendar-settings').getByRole('checkbox',{name:'Время',exact:true});if(!await showTime.isChecked())await showTime.check();await showTime.and(gm.locator('input:enabled:checked')).waitFor();await gm.locator('[data-vtt-calendar] .vtt-calendar-hour').waitFor();
 const yearButton=gm.locator('[data-vtt-calendar]').getByRole('button',{name:/^Год:/});
 await yearButton.waitFor();
 await yearButton.click();
 const year=Number(await box('Год').inputValue());
 await editor.getByRole('button',{name:'Отмена',exact:true}).click();
 await date.click();
 const month=Number(await box('Месяц').inputValue()),day=Number(await box('День').inputValue());
 const start=new Date(0);
 start.setUTCFullYear(year,month-1,day);
 const target=new Date(start);target.setUTCDate(target.getUTCDate()+20);
 if(target.getUTCFullYear()>10000)throw Error('random date too close to calendar maximum');
 await box('Месяц').fill(digits(target.getUTCMonth()+1));await box('День').fill(digits(target.getUTCDate()));await editor.locator('select[data-vtt-climate-control]').selectOption('spring');
 await save();await editor.waitFor({state:'detached'});
 if(target.getUTCFullYear()!==year){await yearButton.click();await box('Год').fill(digits(target.getUTCFullYear()));await save();await editor.waitFor({state:'detached'});}
 await cycle.locator('[data-vtt-cycle-progress]').getByText('20/20',{exact:true}).waitFor();
 assert.equal(await guest.locator('[data-vtt-village-cycle]').count(),0);
 await cycle.getByText('Цикл деревни',{exact:true}).waitFor();await cycle.getByText('готов',{exact:true}).waitFor();
 const fits=()=>gm.locator('[data-vtt-calendar]').evaluate(w=>w.scrollWidth<=w.clientWidth+1&&Array.from(w.querySelectorAll('[data-vtt-village-cycle],[data-vtt-complete-village-cycle]')).every(n=>n.getBoundingClientRect().right<=w.getBoundingClientRect().right+1&&n.getBoundingClientRect().left>=w.getBoundingClientRect().left-1));
 assert.ok(await fits());await gm.setViewportSize({width:390,height:844});assert.ok(await fits(),'ready cycle fits narrow widget');await gm.setViewportSize({width:1363,height:936});
 for(const [width,height] of [[320,568],[568,320],[390,844],[1363,936]]){await gm.setViewportSize({width,height});await gm.waitForFunction(({width,height})=>innerWidth===width&&innerHeight===height,{width,height});await gm.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const covered=await gm.locator('.vtt-panel-header button:visible').evaluateAll(bs=>bs.filter(el=>{const b=el.getBoundingClientRect();return ![.1,.5,.9].every(y=>el.contains(document.elementFromPoint(b.x+b.width/2,b.y+y*b.height)))}).map(b=>b.getAttribute('aria-label')));assert.deepEqual(covered,[],'due cycle cannot cover tab rail '+width);const complete=gm.locator('[data-vtt-complete-village-cycle]');assert(await complete.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}),'due cycle action physically available '+width);const dice=gm.locator('[data-vtt-dice-widget]');assert(await dice.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}),'quick dice physically available during due cycle '+width);}
 const oldDate=await date.innerText();
 await gm.locator('[data-vtt-complete-village-cycle]').click();
 await gm.getByRole('button',{name:'Рост уже учтён',exact:true}).waitFor();
 await gm.getByRole('button',{name:'Роста не было (−1)',exact:true}).waitFor();
 await gm.getByRole('button',{name:'Расходы ≥10 000 зм (+1)',exact:true}).waitFor();
 await gm.locator('[data-vtt-village-growth]').getByRole('button',{name:'Отмена',exact:true}).click();
 assert.equal(await date.innerText(),oldDate,'opening/canceling cycle cannot change campaign clock');
 await gm.reload();await waitVttResume(gm);await cycle.locator('[data-vtt-cycle-progress]').getByText('20/20',{exact:true}).waitFor();
 await gm.locator('[data-vtt-complete-village-cycle]').click();await gm.getByRole('button',{name:'Роста не было (−1)',exact:true}).click();
 await cycle.locator('[data-vtt-cycle-progress]').getByText('0/20',{exact:true}).waitFor();
 assert.equal(await date.innerText(),oldDate,'settling the cycle cannot advance date');
 await gm.locator('[data-vtt-village-cycle-result]').waitFor();assert.match(await gm.locator('[data-vtt-village-cycle-result]').innerText(),/0→-1/);
 await tab(gm,'settings');const files=gm.locator('[data-vtt-game-files]');const [download]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:'JSON игры мастера',exact:true}).click()]);
 const backup=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(backup.map.crowsSettlements.byPoi[home].prosperity,-1);assert.equal(backup.vttMaster.snapshot.calendar.villageCycleLast.resultProsperity,-1);
 assert.equal(backup.vttMaster.snapshot.calendar.villageCycleLast.home,home);assert.equal(backup.vttMaster.snapshot.calendar.villageCycleLast.growth,'none');
 await gm.reload();await waitVttResume(gm);await cycle.locator('[data-vtt-cycle-progress]').getByText('0/20',{exact:true}).waitFor();
 await tab(guest,'chat');assert.equal(await guest.locator('.vtt-chat li').filter({hasText:'Цикл домашней деревни'}).count(),0);await tab(gm,'chat');await gm.locator('.vtt-chat li').filter({hasText:'Цикл домашней деревни'}).waitFor();await tab(gm,'hexcrawl');
 // Rewind dates to original starting date; do not reset the anchor.
 await date.click();await box('Месяц').fill(digits(month));await box('День').fill(digits(day));await save();await editor.waitFor({state:'detached'});
 if(target.getUTCFullYear()!==year){await yearButton.click();await box('Год').fill(digits(year));await save();await editor.waitFor({state:'detached'});}
 await cycle.locator('[data-vtt-cycle-progress]').getByText('0/20',{exact:true}).waitFor();
 assert.equal(await gm.locator('[data-vtt-complete-village-cycle]').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS real UI village cycle 0/20→20/20→0/20, exact prosperity map save and GM-only event, only GM, no date jump, growth choice, cancel, F5, rewind.');
}catch(e){console.error('UI state', (await gm.locator('body').innerText()).slice(0,3500));console.error('guest', (await guest.locator('body').innerText()).slice(0,1200));await gm.screenshot({path:'/tmp/v26-cycle-error.png'});throw e;}finally{await extraContext?.close();await close();}
