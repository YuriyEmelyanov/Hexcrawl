import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle,clock21} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const prefix='crow-pt3-item-',tools=crypto.randomUUID();
const iron=Array.from({length:8},()=>crypto.randomUUID()),typed=prefix+'crafting-material-bar-iron';
const {gm,guests:[a,b],errors,close,relay}=await freshR4({map:regionFixture(),heroSpecs:[
 {name:'Ada',owner:0,rations:4,traits:{mind:1,skills:'Blacksmithing',rules:{skills:['blacksmithing']},beltEntry1:tools,...Object.fromEntries(iron.map((id,i)=>['slotEntry'+(i+2),id]))},items:[
  {id:tools,name:'Blacksmith’s Tools',quantity:1,gear:{width:1,stack:1,itemId:prefix+'blacksmith-s-tools',catalogue:'Blacksmith’s tools'}},
  ...iron.map(id=>({id,name:'Iron bar',quantity:2,gear:{width:1,stack:2,itemId:typed}}))
 ]},
 {name:'Bram',owner:1,rations:4,traits:{mind:0}}],guestCount:2,clearWeather:true});
const activity=(p,name)=>p.getByRole('combobox',{name:'Занятие на отдыхе · '+name,exact:true});
const recipe=(p,name)=>p.getByRole('combobox',{name:'Рецепт · '+name,exact:true});
const pane=p=>p.locator('[data-crow-crafting-panel]');
const receipt=p=>p.locator('[data-crow-guest-rest-receipt]');
const qty=(bundle,id)=>bundle.items.filter(x=>x.gear?.itemId===id).reduce((n,x)=>n+x.quantity,0);
const projects=bundle=>bundle.items.filter(x=>x.gear?.craft);
const roll=(p)=>pane(p).locator('[data-crow-craft-roll]');
async function draft(key,{race=false}={}){
 await gm.evaluate(()=>{Math.random=()=>.999});
 await tab(a,'hexcrawl');await tab(b,'hexcrawl');await tab(gm,'hexcrawl');
 await btn(a,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 await a.getByText('Ваш дозор и запасы',{exact:true}).waitFor();await b.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
 const outdoors=gm.getByRole('checkbox',{name:'В дикой местности',exact:true});if(await outdoors.isChecked()){await outdoors.and(gm.locator('input:enabled')).waitFor();await outdoors.click();await outdoors.and(gm.locator('input:not(:checked)')).waitFor();}
 const miasma=gm.getByRole('checkbox',{name:'В Миазме',exact:true});if(await miasma.isChecked()){await miasma.and(gm.locator('input:enabled')).waitFor();await miasma.click();await miasma.and(gm.locator('input:not(:checked)')).waitFor();}
 await activity(a,'Ada').and(a.locator('select:enabled')).waitFor();
 await activity(a,'Ada').selectOption('craft');await recipe(a,'Ada').and(a.locator('select:enabled')).waitFor();
 const missing=recipe(a,'Ada').locator('option[value="new:crow-pt3-item-heavy-armor"]');
 assert.notEqual(await missing.getAttribute('disabled'),null);assert.match(await missing.textContent(),/Не хватает 8 железных слитков/);
 await recipe(a,'Ada').selectOption(key);
 await a.waitForFunction(k=>document.querySelector('[data-crow-craft-choice]')?.value===k,key);
 assert.equal(await recipe(b,'Ada').count(),0);
 await activity(b,'Bram').and(b.locator('select:enabled')).waitFor();
 await activity(b,'Bram').selectOption('craft');await recipe(b,'Bram').and(b.locator('select:enabled')).waitFor();
 assert.equal(await recipe(b,'Bram').locator('option:not([disabled])').count(),1);
 assert.match(await recipe(b,'Bram').locator('option[value="new:crow-pt3-item-spear"]').textContent(),/Нужна специализация: Кузнечное дело/);
 assert.notEqual(await recipe(b,'Bram').locator('option[value="new:crow-pt3-item-spear"]').getAttribute('disabled'),null);
 await b.getByText('Нет доступных рецептов.',{exact:false}).waitFor();
 await activity(b,'Bram').selectOption('none');await recipe(b,'Bram').waitFor({state:'detached'});
 await gm.waitForFunction(k=>document.querySelector('[aria-label="Рецепт · Ada"]')?.value===k,key);
 await gm.waitForFunction(()=>[...document.querySelectorAll('select')].find(x=>x.getAttribute('aria-label')==='Занятие на отдыхе · Bram')?.value==='none');
 const attest=btn(gm,'Прошло три ДТ');
 if(race){
  await attest.and(gm.locator('button:enabled')).waitFor();
  // Hold the real GM POST with its already-captured revision. A second real
  // guest activity commits while it is in flight; no injected room state or
  // fabricated response. The identical draft/time attestation must rebase.
  await gm.evaluate(()=>{const Original=window.Request,json=Response.json;window.__attestTrace={requests:[],stale:0,conflicts:[]};Response.json=function(data,init){if(init?.status===409){window.__attestTrace.conflicts.push(data?.code??null);if(data?.code==='room-changed')window.__attestTrace.stale++;}return json.call(Response,data,init)};window.Request=class extends Original{constructor(input,init){let command;try{command=JSON.parse(init?.body)}catch{}if(command?.op==='crow-camp-set'&&command.field==='afterThreeDT'){window.__attestTrace.requests.push(command.revision);if(window.__attestTrace.requests.length===1){const bytes=new TextEncoder().encode(init.body);const body=new ReadableStream({start(controller){window.__releaseAttest=()=>{controller.enqueue(bytes);controller.close()};}});super(input,{...init,body,duplex:'half'});return;}}super(input,init)}};});
  await attest.click();await gm.waitForFunction(()=>typeof window.__releaseAttest==='function');
  const before=relay.commands.filter(c=>c.kind==='expedition'&&c.op==='crow-camp-set'&&c.status===200).length;
  await activity(b,'Bram').and(b.locator('select:enabled')).waitFor();await activity(b,'Bram').selectOption('goodSleep');
  await activity(b,'Bram').and(b.locator('select:enabled')).waitFor();await activity(b,'Bram').selectOption('none');
  const until=Date.now()+10000;while(relay.commands.filter(c=>c.kind==='expedition'&&c.op==='crow-camp-set'&&c.status===200).length<before+2&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
  assert.equal(relay.commands.filter(c=>c.kind==='expedition'&&c.op==='crow-camp-set'&&c.status===200).length,before+2,'independent guest edits committed before attestation');
  await gm.evaluate(()=>window.__releaseAttest());
  try{await attest.waitFor({state:'hidden',timeout:8000});}catch(e){console.error('ATTEST RACE',JSON.stringify(await gm.evaluate(()=>window.__attestTrace)));throw e;}
  const trace=await gm.evaluate(()=>window.__attestTrace);assert.equal(trace.stale,1);assert.equal(trace.requests.length,2);assert.ok(trace.requests[1]>trace.requests[0]);console.log('ATTEST RACE',JSON.stringify(trace));
 }else if(await attest.isVisible()){await attest.and(gm.locator('button:enabled')).waitFor();await attest.click();await attest.waitFor({state:'hidden'});}
 const start=gm.getByRole('button',{name:/^(Подтвердить отдых|Подтвердить · 6 ч \/ 3 DT прошло)$/});
 await start.and(gm.locator('button:enabled')).waitFor();
 await start.click();
 await pane(a).waitFor();await pane(gm).waitFor();await pane(b).waitFor();
 assert.equal(await roll(b).count(),0);assert.equal(await pane(b).getByText('Ada',{exact:false}).count(),0);
}
async function setDice(...faces){await gm.evaluate(f=>{let i=0;Math.random=()=>((f[i++]??9)-.5)/10},faces);}
try{
 const before=await heroBundle(a,'Ada');assert.equal(qty(before,typed),16);await clock21(gm);
 await draft('new:'+prefix+'medium-armor');
 await btn(pane(a),'Пропустить ремесло').click();await receipt(a).waitFor();
 assert.match(await receipt(a).innerText(),/Ремесло пропущено/);assert.equal(qty(await heroBundle(a,'Ada'),typed),16);
 await draft('new:'+prefix+'medium-armor',{race:true});
 await setDice(2,3);await roll(a).click();
 const display=pane(a).locator('[data-crow-craft-result]');await display.waitFor();assert.match(await display.innerText(),/6 очков/);
 // Reconnect mid-roll: result must persist and no second roll is offered.
 await a.reload();await tab(a,'hexcrawl');await pane(a).locator('[data-crow-craft-result]').waitFor();
 assert.match(await pane(a).locator('[data-crow-craft-result]').innerText(),/6 очков/);
 assert.equal(await roll(a).count(),0);
 await btn(pane(a),'Принять').click();await receipt(a).waitFor();assert.match(await receipt(a).innerText(),/прогресс 6\/20/);
 const unfinished=await heroBundle(a,'Ada');assert.equal(qty(unfinished,typed),0);assert.equal(qty(unfinished,prefix+'medium-armor'),0);
 assert.equal(projects(unfinished).length,1);assert.equal(projects(unfinished)[0].gear.craft.points,6);
 await a.reload();await tab(a,'characters');await a.getByRole('button',{name:'Ada',exact:true}).waitFor();
 // Exports remap IDs; get the currently projected resume option instead of an exported identifier.
 await gm.evaluate(()=>{Math.random=()=>.999});
 await tab(a,'hexcrawl');await tab(b,'hexcrawl');await tab(gm,'hexcrawl');await btn(a,'Разбить лагерь').click();
 await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 const outdoors=gm.getByRole('checkbox',{name:'В дикой местности',exact:true});if(await outdoors.isChecked()){await outdoors.and(gm.locator('input:enabled')).waitFor();await outdoors.click();await outdoors.and(gm.locator('input:not(:checked)')).waitFor();}
 const miasma=gm.getByRole('checkbox',{name:'В Миазме',exact:true});if(await miasma.isChecked()){await miasma.and(gm.locator('input:enabled')).waitFor();await miasma.click();await miasma.and(gm.locator('input:not(:checked)')).waitFor();}
 await activity(a,'Ada').and(a.locator('select:enabled')).waitFor();await activity(a,'Ada').selectOption('craft');
 await recipe(a,'Ada').and(a.locator('select:enabled')).waitFor();
 const blockedSpear=recipe(a,'Ada').locator('option[value="new:crow-pt3-item-spear"]');
 assert.notEqual(await blockedSpear.getAttribute('disabled'),null);assert.match(await blockedSpear.textContent(),/Не хватает 1 железного слитка/);
 const key=await recipe(a,'Ada').locator('option[value^="resume:"]:not([disabled])').first().getAttribute('value');
 assert.ok(key);await recipe(a,'Ada').selectOption(key);
 await recipe(gm,'Ada').waitFor({state:'attached'});await gm.waitForFunction(k=>document.querySelector('[aria-label="Рецепт · Ada"]')?.value===k,key);
 const attest=btn(gm,'Прошло три ДТ');if(await attest.isVisible()){await attest.and(gm.locator('button:enabled')).waitFor();await attest.click();await attest.waitFor({state:'hidden'});}
 const start=gm.getByRole('button',{name:/^(Подтвердить отдых|Подтвердить · 6 ч \/ 3 DT прошло)$/});
 await start.and(gm.locator('button:enabled')).waitFor();await start.click();
 await pane(a).waitFor();await setDice(6,7);await roll(a).click();
 await pane(a).locator('[data-crow-craft-result]').filter({hasText:'14 очков'}).waitFor();
 await btn(pane(a),'Принять').click();await receipt(a).waitFor();assert.match(await receipt(a).innerText(),/готово 1/);
 const completed=await heroBundle(a,'Ada');assert.equal(qty(completed,prefix+'medium-armor'),1);assert.equal(qty(completed,typed),0);assert.equal(projects(completed).length,0);
 await a.reload();await tab(a,'characters');await a.getByRole('button',{name:'Ada',exact:true}).waitFor();
 assert.equal(qty(await heroBundle(a,'Ada'),prefix+'medium-armor'),1);
 assert.deepEqual(errors,[]);
 console.log('PASS two mobile players: skip without material debit, own recipe, private roll, mid-roll reconnect, debit 16 iron once at 6/20, finish on next rest at 20/20, reload one armor');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText().catch(()=>'<closed>')).slice(-4000));console.error('A',(await a.locator('body').innerText().catch(()=>'<closed>')).slice(-3500));throw e;}finally{await close()}
