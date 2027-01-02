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
const actualStep=async(p,key)=>{
 await p.locator('[data-crow-lost-next-hex="'+key+'"]').waitFor({state:'attached'});
 const hex=p.locator('polygon.hex[data-hex-key="'+key+'"]:not(.candidate)');await hex.scrollIntoViewIfNeeded();
 const bounds=await hex.boundingBox();assert.ok(bounds);await p.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
};
const guestOffset=async(p,dx,dy)=>{
 const pos=await p.evaluate(([dx,dy])=>{const [q,r]=document.querySelector('#position').value.split(',').map(Number),m=document.querySelector('[data-room-layer]').getScreenCTM();return new DOMPoint(28*Math.sqrt(3)*(q+dx+(r+dy)/2),42*(r+dy)).matrixTransform(m).toJSON();},[dx,dy]);
 await p.mouse.click(pos.x,pos.y);
};
const getRations=async(p,name)=>(await heroBundle(p,name)).items.filter(x=>x.gear?.itemId==='crow-pt3-item-ration').reduce((n,x)=>n+x.quantity,0);
const privateSelectors='[data-crow-navigation-private],[data-crow-lost-route],[data-crow-navigation-plan],[data-crow-navigation-recover],[data-party-decision=route],[data-crow-lost-actual-route],[data-crow-lost-next-hex],[data-crow-lost-edit]';
async function publicMorning(p,name){
 await tab(p,'hexcrawl');await dayBtn(p,'Роли').click();
 const screen=await p.waitForFunction(name=>{
  // The Guide's +1 is visible before the Scout's assignment reaches the
  // other guest. Await both actual public pace widgets, not merely +1 or
  // the owner's role row, and capture the complete screen in that same read.
  const panel=document.querySelector('[data-party-panel-status]'),compact=document.querySelector('.jr-crows-widget');
  const visible=(root,selector)=>[...(root?.querySelectorAll(selector)??[])].find(e=>e.getClientRects().length);
  const panelMeta=visible(panel,'[data-party-travel-meta]'),compactMeta=visible(compact,'[data-party-travel-meta]');
  const panelMods=visible(panel,'[data-party-travel-modifiers]'),compactMods=visible(compact,'[data-party-travel-modifiers]');
  if(!/EN 4→3\s*$/.test(panelMeta?.innerText??'')||!/EN 3\s*$/.test(compactMeta?.innerText??'')||panelMods?.innerText.trim()!=='Роли (план) +1'||compactMods?.innerText.trim()!=='Роли (план) +1')return false;
  const roleRows=[...document.querySelectorAll('[data-crow-role-row]')].map(e=>e.innerText);
  const expected=name==='Ada'?'Ada\tОбычный путь\t+1 гекс':'Bram\tРазведать опасности\tEN пути −1';
  if(roleRows.length!==1||roleRows[0]!==expected)return false;
  if(document.querySelector('#map')?.getAttribute('aria-busy')!=='false'||!document.querySelector('#map [data-room-layer]')?.getScreenCTM())return false;
  return {
   position:document.querySelector('#position')?.value,
   cells:[...document.querySelectorAll('#map [data-cell]')].map(e=>e.getAttribute('data-cell')).sort(),
   roleRows,
   widget:[...document.querySelectorAll('[data-party-travel-meta], [data-party-travel-modifiers]')].filter(e=>e.getClientRects().length).map(e=>e.innerText),
   range:[...document.querySelectorAll('[data-vtt-next-hex],[data-vtt-next-blocked]')].map(e=>[e.getAttribute('data-vtt-next-hex'),e.getAttribute('data-vtt-next-blocked')]).sort(),
   secret:document.querySelectorAll('[data-crow-navigation-private],[data-crow-lost-route],[data-crow-navigation-plan],[data-crow-navigation-recover],[data-party-decision=route],[data-crow-lost-actual-route],[data-crow-lost-next-hex],[data-crow-lost-edit]').length
  };
 },name);
 return screen.jsonValue();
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
  if(lost){
   // A guest may extend their public proposal while the Ref edits locally.
   // The old draft is discarded, never submitted against a newer proposal.
   await gm.locator('[data-crow-lost-override-toggle]').click();await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'0/1'}).waitFor();
   await actualStep(gm,'1,0');await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'1/1'}).waitFor();
   await a.locator('[data-proposal]').waitFor({state:'attached'});await guestOffset(a,-2,0);
   await a.waitForFunction(()=>document.querySelector('[data-proposal]')?.getAttribute('points')?.trim().split(/\s+/).length===3);
   await gm.waitForFunction(()=>document.querySelector('[data-vtt-proposal] polyline')?.getAttribute('points')?.trim().split(/\s+/).length===3);
   await gm.locator('[data-crow-lost-edit]').waitFor({state:'detached'});
   // A longer public proposal is shortened privately by selecting one hex.
   await gm.locator('[data-crow-lost-override-toggle]').click();await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'0/2'}).waitFor();
   assert.equal(await gm.locator('[data-vtt-confirm]').isDisabled(),true);
   // Guest path W,W ends at 0,0; the second private click must extend
   // the actual E step's endpoint 3,0, not the public one.
   const unchangedGuestProposal=await a.locator('[data-proposal]').getAttribute('points');
   await actualStep(gm,'3,0');await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'1/2'}).waitFor();
   await actualStep(gm,'3,1');await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'2/2'}).waitFor();
   assert.equal(await gm.locator('[data-crow-lost-route-step]').count(),2);
   assert.equal(await gm.locator('[data-vtt-party="2,0"]').count(),1);
   assert.equal(await a.locator('[data-proposal]').getAttribute('points'),unchangedGuestProposal);
   for(const p of [a,b])assert.equal(await p.locator(privateSelectors).count(),0);
   await gm.locator('[data-crow-lost-reset]').click();
   await actualStep(gm,'1,0');await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'1/2'}).waitFor();
   await gm.locator('[data-crow-lost-actual-route=draft]').waitFor({state:'attached'});
   if(process.env.LOST_MAP_EVIDENCE)await gm.screenshot({path:process.env.LOST_MAP_EVIDENCE+'-draft.png'});
   assert.equal(await gm.locator('[data-vtt-party="2,0"]').count(),1);
   for(const p of [a,b])assert.equal(await p.locator(privateSelectors).count(),0);
   await gm.locator('[data-crow-lost-override]').click()
  }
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
  // Both independent guests must display the same authoritative public
  // Guide +1 and Scout EN−1 before comparing hidden Lost conditions.
  const before=await Promise.all([publicMorning(a,'Ada'),publicMorning(b,'Bram')]);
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
  const after=await Promise.all([publicMorning(a,'Ada'),publicMorning(b,'Bram')]);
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
   await gm.locator('[data-crow-lost-actual-route=rolled] [data-crow-lost-route-line]').waitFor({state:'attached'});
   assert.notEqual(await gm.locator('[data-vtt-proposal] polyline').first().getAttribute('points'),await gm.locator('[data-crow-lost-route-line]').getAttribute('points'));
   if(process.env.LOST_MAP_EVIDENCE)await gm.screenshot({path:process.env.LOST_MAP_EVIDENCE+'-rolled.png'});
   assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),'1,0');
   assert.equal(await a.locator('[data-proposal]').getAttribute('points'),proposed);
   assert.equal(await a.locator(privateSelectors).count(),0);assert.equal(await b.locator(privateSelectors).count(),0);
   await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=movement]').click();
   await gm.locator('[data-crow-navigation-plan]').filter({hasText:'3 → В'}).waitFor();
   await gm.locator('[data-crow-lost-actual-route=rolled]').waitFor({state:'attached'});
   assert.equal(await gm.locator('[data-vtt-confirm]').isEnabled(),true);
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
   await clickVttNeighbor(a,3);await gm.locator('[data-crow-navigation-roll]').waitFor();
   const guestProposal=await a.locator('[data-proposal]').getAttribute('points');
   await gm.evaluate(()=>{Math.random=()=>0}); // NW is off the narrow map
   await gm.locator('[data-crow-navigation-roll]').click();
   await gm.locator('[data-crow-lost-route-offmap]').waitFor({state:'attached'});
   assert.equal(await gm.locator('[data-vtt-confirm]').isDisabled(),true);
   if(process.env.LOST_MAP_EVIDENCE)await gm.screenshot({path:process.env.LOST_MAP_EVIDENCE+'-offmap.png'});
   await gm.locator('[data-crow-lost-override-toggle]').click();
   await actualStep(gm,'3,0');await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'1/1'}).waitFor();
   // Undo/reset/reselect remain local and don't replace the player's proposal.
   await gm.locator('[data-crow-lost-undo]').click();await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'0/1'}).waitFor();
   await gm.locator('.cp-navigation-keyboard summary').click();await gm.locator('[data-crow-lost-direction="3"]').click();await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'1/1'}).waitFor();
   await gm.locator('[data-crow-lost-reset]').click();await actualStep(gm,'1,0');
   assert.equal(await a.locator('[data-proposal]').getAttribute('points'),guestProposal);
   for(const p of [a,b])assert.equal(await p.locator(privateSelectors).count(),0);
   // Leaving the map editor mode discards only the local manual draft, not
   // the original proposal or authority-persisted secret roll.
   await tab(gm,'world');assert.equal(await gm.locator('[data-crow-lost-edit]').count(),0);
   await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=movement]').click();await gm.locator('[data-crow-lost-route-offmap]').waitFor({state:'attached'});
   assert.equal(await gm.locator('[data-vtt-confirm]').isDisabled(),true);
   await gm.locator('[data-crow-lost-override-toggle]').click();await actualStep(gm,'1,0');
   await gm.locator('[data-crow-lost-edit-cancel]').click();await gm.locator('[data-crow-lost-route-offmap]').waitFor({state:'attached'});
   await gm.locator('[data-crow-lost-override-toggle]').click();await actualStep(gm,'1,0');
   await gm.locator('[data-crow-lost-override]').click();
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


// A held proposal can legally survive a camp. Starting a rest must discard
// the local GM draft, and a pending crafting phase cannot start another.
async function draftRestGuard(){
 const prefix='crow-pt3-item-',tools=crypto.randomUUID(),iron=Array.from({length:8},()=>crypto.randomUUID());
 const {gm,guests:[a,b],errors,close,relay}=await freshR4({map:mapFixture(),heroSpecs:[
  {name:'Ada',owner:0,rations:4,traits:{mind:1,skills:'Blacksmithing',rules:{skills:['blacksmithing']},beltEntry1:tools,...Object.fromEntries(iron.map((id,i)=>['slotEntry'+(i+2),id]))},items:[
   {id:tools,name:'Blacksmith’s Tools',quantity:1,gear:{width:1,stack:1,itemId:prefix+'blacksmith-s-tools',catalogue:'Blacksmith’s tools'}},
   ...iron.map(id=>({id,name:'Iron bar',quantity:2,gear:{width:1,stack:2,itemId:prefix+'crafting-material-bar-iron'}}))]},
  {name:'Bram',owner:1,rations:4}],guestCount:2,clearWeather:true});
 let stage='initial';
 const movement=()=>gm.locator('[data-hexcrawl-local-tab=movement]').click();
 const pane=p=>p.locator('[data-crow-crafting-panel]');
 const original=()=>gm.locator('[data-vtt-proposal] polyline').first().getAttribute('points');
 async function assertLocked(proposal){
  await movement();await gm.locator('[data-crow-lost-rest-lock]').waitFor();
  assert.equal(await gm.locator('[data-crow-lost-override-toggle]').isDisabled(),true);
  assert.equal(await gm.locator('[data-vtt-confirm]').isDisabled(),true);
  assert.equal(await gm.locator('[data-crow-lost-edit],[data-crow-lost-actual-route],[data-crow-lost-next-hex]').count(),0);
  assert.equal(await original(),proposal);assert.equal(await gm.locator('[data-vtt-party="2,0"]').count(),1);
  for(const p of [a,b])assert.equal(await p.locator(privateSelectors).count(),0);
 }
 try{
  await assign(a,'Ada','shortcut');await dayBtn(gm,'Роли').click();await roleRow(gm,'Ada').getByText('Срезать путь',{exact:true}).waitFor();
  await gm.evaluate(()=>{Math.random=()=>0});await rollRole(a,'Ada');await roleRow(gm,'Ada').getByText(/Ступень I\s*·/).waitFor();
  // Complete the day's encounter decisions before the early camp. Holding
  // a proposal is allowed for Master camp, unfinished encounters are not.
  await gm.evaluate(()=>{Math.random=()=>.999});await dayBtn(gm,'Встречи').click();
  for(let i=0;i<2;i++){await dayBtn(gm,'Пропустить (решение мастера)').click();await day(gm).locator('.cp-check').nth(i).waitFor();}
  await clickVttNeighbor(a,3);await gm.locator('[data-crow-lost-override-toggle]').click();
  await actualStep(gm,'1,0');await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'1/1'}).waitFor();
  const proposal=await original();
  stage='rest draft clears private map selection';
  await gm.evaluate(()=>{Math.random=()=>.999});
  await dayBtn(gm,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
  await assertLocked(proposal);
  stage='pending craft phase locks movement';
  await dayBtn(gm,'Лагерь').click();
  for(const name of ['В дикой местности','В Миазме']){
   const input=gm.getByRole('checkbox',{name,exact:true});
   if(await input.isChecked()){await input.and(gm.locator('input:enabled')).waitFor();await input.click();await input.and(gm.locator('input:not(:checked)')).waitFor();}
  }
  await a.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
  const activity=a.getByRole('combobox',{name:'Занятие на отдыхе · Ada',exact:true});await activity.and(a.locator('select:enabled')).waitFor();await activity.selectOption('craft');
  const recipe=a.getByRole('combobox',{name:'Рецепт · Ada',exact:true});await recipe.and(a.locator('select:enabled')).waitFor();await recipe.selectOption('new:'+prefix+'medium-armor');
  await gm.waitForFunction(k=>document.querySelector('[aria-label="Рецепт · Ada"]')?.value===k,'new:'+prefix+'medium-armor');
  const attest=btn(gm,'Прошло три ДТ');if(await attest.isVisible()){await attest.click();await attest.waitFor({state:'hidden'});}
  const start=gm.getByRole('button',{name:/^(Подтвердить отдых|Подтвердить · 6 ч \/ 3 DT прошло)$/});await start.and(gm.locator('button:enabled')).waitFor();await start.click();
  await pane(a).waitFor();await pane(gm).waitFor();await pane(b).waitFor();
  await assertLocked(proposal);
  stage='completed rest, held proposal requires fresh private selection';
  await btn(pane(a),'Пропустить ремесло').click();await a.locator('[data-crow-guest-rest-receipt]').waitFor();
  await gm.locator('[data-crow-lost-rest-lock]').waitFor({state:'detached'});
  await movement();await gm.locator('[data-crow-lost-override-toggle]').and(gm.locator('button:enabled')).waitFor();
  assert.equal(await original(),proposal);assert.equal(await gm.locator('[data-vtt-party="2,0"]').count(),1);
  assert.equal(await gm.locator('[data-crow-lost-edit],[data-crow-lost-actual-route]').count(),0);
  assert.equal(await gm.locator('[data-vtt-confirm]').isDisabled(),true);
  await gm.locator('[data-crow-lost-override-toggle]').click();await gm.locator('[data-crow-lost-draft-count]').filter({hasText:'0/1'}).waitFor();
  await actualStep(gm,'1,0');await gm.locator('[data-crow-lost-override]').and(gm.locator('button:enabled')).click();
  await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});
  assert.deepEqual(errors,[]);
  console.log('PASS held proposal unchanged through early camp and pending craft; private draft cleared/locked, new-day route explicitly selected and confirmed.');
 }catch(e){console.error('REST GUARD',stage,e.message,JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('A',(await a.locator('body').innerText()).slice(-3500));throw e}
 finally{await close()}
}
await draftRestGuard();
