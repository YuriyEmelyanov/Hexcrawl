import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {dayBtn,rolePane,roleClose,selectRole,roleRow,rollRole,requestRest} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {waitVttResume} from './vtt-start.mjs';
const guestReady=async(p)=>{await tab(p,'hexcrawl');await p.locator('#map[aria-busy=false] [data-room-layer]').waitFor({state:'attached'});};
const selectedRole=(p,name,index)=>roleRow(p,name).locator('.cp-role-result').filter({hasText:new RegExp('^Ступень '+(index?'III':'I')+'(?:\\s|$)')});
for(const guideIndex of [0,1]){
 const compass=crypto.randomUUID(),spyglass=crypto.randomUUID(),spec=(name,owner,trait,item,id)=>({name,owner,traits:{mind:2,agility:2,purchasedTraits:[trait],spentXP:500,xp:500,restedXP:500,slotEntry2:id},items:[{id,name:item,quantity:1,gear:{width:1,stack:item==='Compass'?3:2,itemId:'crow-pt3-item-'+item.toLowerCase(),catalogue:item}}]});
 const {gm,guests:[a,b],close,errors}=await freshR4({heroSpecs:[spec('Ada',0,'trait-travel-2','Compass',compass),spec('Bram',1,'trait-travel-1','Spyglass',spyglass)],guestCount:2,guestViewport:{width:1363,height:936},clearWeather:true});
 const choice=p=>p.locator('[data-crow-role-choice]:visible');
 const sequence=()=>{let i=0;Math.random=()=>[.3,.3,.8,.8][i++%4]};
 try{
  for(const p of [a,b])await p.locator('.jr-crows-widget').getByRole('button',{name:'Bram · Без роли',exact:true}).waitFor();
  await rolePane(a,['Ada']);await selectRole(a,'Ada','shortcut');await roleClose(a);
  await rolePane(b,['Bram']);await selectRole(b,'Bram','scoutShelter');await roleClose(b);
  await dayBtn(gm,'Роли').click();await dayBtn(a,'Роли').click();await dayBtn(b,'Роли').click();
  await gm.evaluate(sequence);await rollRole(a,'Ada');await roleRow(a,'Ada').locator('[data-crow-role-choice-waiting]').waitFor();
  await choice(gm).locator('[data-crow-role-choice-index="1"]').waitFor();assert.equal(await choice(a).count(),0);assert.equal(await choice(b).count(),0);assert.match(await choice(gm).innerText(),/4 \+ 4 = 10/);assert.match(await choice(gm).innerText(),/9 \+ 9 = 20/);
  const old=await choice(gm).innerText();await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Роли').click();await choice(gm).locator('[data-crow-role-choice-index="1"]').waitFor();assert.equal(await choice(gm).innerText(),old);
  await Promise.all([a.reload(),b.reload()]);for(const p of [a,b]){await guestReady(p);await dayBtn(p,'Роли').click();}
  await roleRow(a,'Ada').locator('[data-crow-role-choice-waiting]').waitFor();await roleRow(b,'Bram').getByText(/Ожидает:/).waitFor();assert.equal(await choice(a).count(),0);assert.equal(await choice(b).count(),0);
  await choice(gm).locator('[data-crow-role-choice-index="'+guideIndex+'"]').click();await selectedRole(gm,'Ada',guideIndex).waitFor();await choice(gm).waitFor({state:'detached'});
  await roleRow(a,'Ada').getByText('Проверено · результат у мастера',{exact:true}).waitFor();
  await gm.evaluate(sequence);await rollRole(b,'Bram');await choice(b).locator('[data-crow-role-choice-index="1"]').waitFor();await choice(gm).locator('[data-crow-role-choice-index="1"]').waitFor();assert.equal(await choice(gm).innerText(),await choice(b).innerText());
  await a.reload();await guestReady(a);await dayBtn(a,'Роли').click();await roleRow(a,'Ada').getByText('Проверено · результат у мастера',{exact:true}).waitFor();assert.equal(await choice(a).count(),0);assert.match(await choice(b).innerText(),/4 \+ 4 = 10/);assert.match(await choice(b).innerText(),/9 \+ 9 = 20/);
  const scoutOptions=await choice(b).innerText();await b.reload();await guestReady(b);await dayBtn(b,'Роли').click();await choice(b).locator('[data-crow-role-choice-index="1"]').waitFor();assert.equal(await choice(b).innerText(),scoutOptions);
  if(guideIndex===1){await requestRest(gm);for(const p of [a,b]){await dayBtn(p,'Лагерь').click();await p.getByText('Ваш дозор и запасы',{exact:true}).waitFor();}await choice(b).waitFor();assert.equal(await choice(a).count(),0);}
  const scoutIndex=1-guideIndex;await choice(b).locator('[data-crow-role-choice-index="'+scoutIndex+'"]').click();await choice(b).waitFor({state:'detached'});
  if(guideIndex===1){await gm.locator('[data-crow-rest-plan-summary]').waitFor();await dayBtn(b,'Роли').click();await dayBtn(gm,'Роли').click();}
  await selectedRole(b,'Bram',scoutIndex).waitFor();
  // Owner's committed response can render before the master's next snapshot.
  // Require the master's actual selected tier, then assert the choice is gone.
  await selectedRole(gm,'Bram',scoutIndex).waitFor();assert.equal(await choice(gm).count(),0);assert.deepEqual(errors,[]);
  console.log('PASS actual Guide GM-only choice '+guideIndex+' and own Scout choice '+scoutIndex+', both exact alternatives survive F5, foreign dice hidden');
 }finally{await close();}
}

// Direct route confirmation is the fallback when a safe Guide was not prepared.
// It commits the safe result before travel, without a fictitious roll or new guest choice.
{
 const id=crypto.randomUUID();
 const {gm,guests:[a,b],close,errors}=await freshR4({heroSpecs:[{name:'Ada',owner:0,traits:{mind:2,purchasedTraits:['trait-travel-2'],spentXP:500,xp:500,restedXP:500,slotEntry2:id},items:[{id,name:'Compass',quantity:1,gear:{width:1,stack:3,itemId:'crow-pt3-item-compass',catalogue:'Compass'}}]},{name:'Bram',owner:1}],guestCount:2,guestViewport:{width:1363,height:936},clearWeather:true});
 try{
  for(const p of [a,b])await p.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Без роли',exact:true}).waitFor();
  await rolePane(a,['Ada']);await selectRole(a,'Ada','normalRoute');await roleClose(a);
  await gm.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник',exact:true}).waitFor();
  await a.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник',exact:true}).waitFor();await a.locator('#map[aria-busy=false] [data-room-layer]').waitFor({state:'attached'});
  await clickVttNeighbor(a,3);await gm.locator('[data-hexcrawl-local-tab=movement]').click();await gm.locator('[data-vtt-confirm]:enabled').click();
  await gm.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник · без броска',exact:true}).waitFor();
  assert.equal(await gm.locator('[data-vtt-party="2,0"]').count(),1);await gm.getByText('Роли готовы · подтвердите путь.',{exact:true}).waitFor();
  await a.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник · без броска',exact:true}).waitFor();
  await b.reload();await guestReady(b);await b.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник',exact:true}).waitFor();
  for(const p of [a,b]){assert.equal(await p.locator('[data-crow-role-choice]:visible').count(),0);assert.equal(await p.locator('[data-crow-role-choice-waiting]:visible').count(),0);}
  await gm.evaluate(()=>{Math.random=()=>.99});await gm.locator('[data-vtt-confirm]:enabled').click();await gm.locator('[data-vtt-party="1,0"]').waitFor();for(const p of [a,b])await p.waitForFunction(()=>document.querySelector('#position')?.value==='1,0'||document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')==='1,0');assert.deepEqual(errors,[]);
  console.log('PASS direct safe Guide route preflight, no choice/dice and second confirmation moves');
 }finally{await close();}
}
