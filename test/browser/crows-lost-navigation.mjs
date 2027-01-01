import assert from 'node:assert/strict';
import {freshR4,btn,tab,clock21,heroBundle} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {day,dayBtn,rolePane,selectRole,roleClose,roleField,roleRow,rollRole} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {waitVttResume} from './vtt-start.mjs';

const mapFixture=()=>{
 const map=regionFixture();
 map.map.regions.forEach(r=>{r.heightLevel=1;r.biomeId='open_plains';r.pointsOfInterest=[];r.pointOfInterestKinds={};r.suppressCentralPoi=true});
 map.map.biomeOverrideByHexKey={};map.map.roads=[];map.map.rivers=[];map.map.crossings=[];map.map.gmNotesByHexKey={};map.map.poiDiscovery={};map.map.toponyms.names={};
 return map;
};
const assign=async(p,name,task)=>{await tab(p,'hexcrawl');await rolePane(p,[name]);await selectRole(p,name,task);await roleClose(p);await dayBtn(p,'Роли').click()};
const opts=async(p,name)=>{await tab(p,'hexcrawl');await rolePane(p,[name]);const out=await roleField(p,name).locator('option').evaluateAll(els=>els.map(e=>({value:e.value,label:e.textContent,disabled:e.disabled})));await roleClose(p);return out};
const getRations=async(p,name)=>(await heroBundle(p,name)).items.filter(x=>x.gear?.itemId==='crow-pt3-item-ration').reduce((n,x)=>n+x.quantity,0);
const privateSelectors='[data-crow-navigation-private],[data-crow-lost-route],[data-crow-navigation-plan],[data-crow-navigation-recover],[data-party-decision=route]';
async function publicMorning(p){
 await tab(p,'hexcrawl');await dayBtn(p,'Роли').click();
 return p.evaluate(()=>({
  position:document.querySelector('#position')?.value,
  cells:[...document.querySelectorAll('#map [data-cell]')].map(e=>e.getAttribute('data-cell')).sort(),
  roleRows:[...document.querySelectorAll('[data-crow-role-row]')].map(e=>e.innerText),
  widget:[...document.querySelectorAll('[data-party-travel-meta], [data-party-travel-modifiers]')].filter(e=>e.getClientRects().length).map(e=>e.innerText),
  range:[...document.querySelectorAll('[data-vtt-next-hex],[data-vtt-next-blocked]')].map(e=>[e.getAttribute('data-vtt-next-hex'),e.getAttribute('data-vtt-next-blocked')]).sort(),
  secret:document.querySelectorAll('[data-crow-navigation-private],[data-crow-lost-route],[data-crow-navigation-plan],[data-crow-navigation-recover],[data-party-decision=route]').length
 }));
}
async function run(lost){
 const {gm,guests:[a,b],errors,close,relay}=await freshR4({map:mapFixture(),heroSpecs:[{name:'Ada',owner:0,rations:2,traits:{mind:0,agility:0}},{name:'Bram',owner:1,rations:2}],guestCount:2,clearWeather:true});
 let stage='initial';
 try{
  assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),'2,0');
  await assign(a,'Ada','shortcut');await dayBtn(gm,'Роли').click();await roleRow(gm,'Ada').getByText('Срезать путь',{exact:true}).waitFor();
  await gm.evaluate(value=>{Math.random=()=>value},lost?0:.999);
  await rollRole(a,'Ada');
  await roleRow(gm,'Ada').getByText(lost?/Ступень I\s*·/:/Ступень III\s*·/).waitFor();
  await gm.evaluate(()=>{Math.random=()=>.999});
  for(const p of [a,b])assert.equal(await p.locator(privateSelectors).count(),0);
  stage='same initial path';
  await clickVttNeighbor(a,3);await gm.locator('[data-vtt-confirm]').waitFor();
  if(lost){await gm.locator('[data-crow-lost-override-toggle]').click();await gm.locator('[data-crow-lost-override]').click()}
  else await gm.locator('[data-vtt-confirm]').click();
  await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});await a.locator('[data-proposal]').first().waitFor({state:'detached'});
  stage='completed rest';
  await clock21(gm);await tab(a,'hexcrawl');await btn(a,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
  await btn(gm,'Подтвердить отдых').and(gm.locator('button:enabled')).click();
  await dayBtn(a,'Лагерь').click();await dayBtn(b,'Лагерь').click();await a.locator('[data-crow-guest-rest-receipt]').waitFor();await b.locator('[data-crow-guest-rest-receipt]').waitFor();
  assert.equal(await getRations(a,'Ada'),1);assert.equal(await getRations(b,'Bram'),1);
  stage='post-rest reconnect';
  await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await a.reload();await tab(a,'hexcrawl');await b.reload();await tab(b,'hexcrawl');
  await gm.locator('[data-vtt-party="1,0"]').waitFor();
  await dayBtn(gm,'Роли').click();
  if(lost)await gm.locator('[data-crow-navigation-private]').getByText('Отряд заблудился · только мастер').waitFor();
  else assert.equal(await gm.locator('[data-crow-navigation-private]').count(),0);
  const options=await Promise.all([opts(a,'Ada'),opts(b,'Bram')]);
  assert.ok(options.every(o=>o.some(row=>row.value==='normalRoute'&&!row.disabled)&&o.some(row=>row.value==='backOnTrack'&&!row.disabled)));
  await assign(a,'Ada','normalRoute');await assign(b,'Bram','scoutDanger');
  await roleRow(gm,'Ada').getByText(lost?'Восстановить ориентировку':'Обычный путь',{exact:true}).waitFor();
  await roleRow(gm,'Bram').getByText('Разведать опасности',{exact:true}).waitFor();
  await roleRow(a,'Ada').getByText('Обычный путь',{exact:true}).waitFor();await roleRow(b,'Bram').getByText('Разведать опасности',{exact:true}).waitFor();
  // Give both guest views the same post-assignment authority observation.
  await a.waitForFunction(()=>[...document.querySelectorAll('[data-party-travel-modifiers]')].some(e=>e.textContent.includes('+1')));
  await b.waitForFunction(()=>[...document.querySelectorAll('[data-party-travel-modifiers]')].some(e=>e.textContent.includes('+1')));
  const before=await Promise.all([publicMorning(a),publicMorning(b)]);
  stage='private guide recovery and guest plan';
  // The encounter decision resolves the safe role predecessors and the
  // private actual Guide check. Skip encounters in both branches, keeping
  // RNG constant until the private test resolves: page/framework RNG must
  // never consume a finite sequence of dice intended for the rules test.
  await gm.evaluate(()=>{Math.random=()=>0});
  await dayBtn(gm,'Встречи').click();
  for(let i=0;i<2;i++){
   await dayBtn(gm,'Пропустить (решение мастера)').click();
   await day(gm).locator('.cp-check').nth(i).waitFor();
  }
  await gm.evaluate(()=>{Math.random=()=>.999});
  const after=await Promise.all([publicMorning(a),publicMorning(b)]);
  for(const p of [a,b])assert.equal(await p.locator(privateSelectors).count(),0);
  if(lost){
   await dayBtn(gm,'Роли').click();await gm.locator('[data-crow-navigation-recovery]').filter({hasText:'I'}).waitFor();
   assert.match(await gm.locator('[data-crow-navigation-recovery]').innerText(),/остаётся потерянным/);
   stage='secret d6 and actual different route';
   await clickVttNeighbor(a,3);await gm.locator('[data-crow-navigation-roll]').waitFor();
   await gm.evaluate(()=>{Math.random=()=>.35}); // d6 3 = east, proposed west
   const proposed=await a.locator('[data-proposal]').getAttribute('points');
   await gm.locator('[data-crow-navigation-roll]').click();
   await gm.locator('[data-crow-navigation-plan]').filter({hasText:'3 → В'}).waitFor();
   assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),'1,0');
   assert.equal(await a.locator('[data-proposal]').getAttribute('points'),proposed);
   assert.equal(await a.locator(privateSelectors).count(),0);assert.equal(await b.locator(privateSelectors).count(),0);
   await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=movement]').click();
   await gm.locator('[data-crow-navigation-plan]').filter({hasText:'3 → В'}).waitFor();
   await gm.locator('[data-vtt-confirm]').click();await gm.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
   // A GM reload interrupts the loopback transport. Absence of the old
   // proposal alone is not proof of arrival: the map itself may be absent.
   // Reconnect both real guest clients and require the newer authoritative
   // spent counter plus a rendered interactive map before another click.
   stage='guest reconnect after actual arrival';
   await Promise.all([a.reload(),b.reload()]);
   for(const p of [a,b]){
    await tab(p,'hexcrawl');
    await p.locator('#map[aria-busy=false]').waitFor();
    await p.locator('.jr-crows-widget').getByRole('img',{name:/Пройдено 1 \/ 3 · Осталось 2/i}).waitFor();
    await p.locator('[data-proposal]').waitFor({state:'detached'});
    await p.waitForFunction(()=>!!document.querySelector('[data-room-layer]')?.getScreenCTM()&&!!document.querySelector('#position')?.value);
   }
   stage='actual exhaustion cue';
   await clickVttNeighbor(a,3);await gm.locator('[data-crow-lost-override-toggle]').click();await gm.locator('[data-crow-lost-override]').click();
   await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});
   for(const p of [a,b]){await p.locator('[data-party-movement-exhausted]').filter({hasText:'Дневной переход завершён'}).first().waitFor();await p.locator('[data-party-panel-status]').getByText('Разбейте лагерь',{exact:true}).waitFor();assert.equal(await p.locator('[data-party-panel-status]').getByText('Проложите путь',{exact:true}).count(),0);assert.equal(await p.locator(privateSelectors).count(),0);}
   await gm.locator('[data-crow-navigation-recover=landmark]').first().click();
   await gm.locator('[data-crow-navigation-private]').getByText('Ориентировка восстановлена · только мастер').waitFor({state:'visible'});
   assert.equal(await a.locator(privateSelectors).count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log(lost?'LOST':'UNANCHORED NOT LOST','post-rest screens',JSON.stringify({options,before,after}));
  return {options,before,after};
 }catch(e){console.error(lost?'LOST':'NORMAL',stage,e.message,JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('GUEST',(await a.locator('body').innerText()).slice(-2500));throw e}
 finally{await close()}
}
const a=await run(false),b=await run(true);
assert.deepEqual(a.options,b.options);
assert.deepEqual(a.before,b.before);
assert.deepEqual(a.after,b.after);
console.log('PASS matched real two-guest mornings after rest and reload; same role options, map fragment, planned math and public role rows; private Tier-I recovery, persisted secret d6, different actual arrival, explicit landmark recovery and no page errors.');
