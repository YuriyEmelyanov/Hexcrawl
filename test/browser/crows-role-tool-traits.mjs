import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {dayBtn,rolePane,roleClose,selectRole,roleRow,rollRole,requestRest} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {toPixel} from '../../src/rendering/baseHexArtwork.ts';
const guestReady=async(p)=>{await tab(p,'hexcrawl');await p.locator('#map[aria-busy=false] [data-room-layer]').waitFor({state:'attached'});};
const selectedRole=(p,name,high)=>roleRow(p,name).getByRole('cell').last().getByText(new RegExp('^Ступень '+(high?'III':'I')+'(?:\\s|$)'));
const guestPartyAt=(p,q,r)=>p.waitForFunction(({q,r,x,y})=>{
 const map=document.querySelector('#map'),marker=map?.querySelector('[data-party]');
 return map?.getAttribute('aria-busy')==='false'&&marker?.getClientRects().length>0&&!marker.hasAttribute('data-vtt-party-moving')&&Number(marker.getAttribute('cx'))===x&&Number(marker.getAttribute('cy'))===y&&document.querySelector('#position')?.value===q+','+r;
},{q,r,...toPixel(q,r)});
const selectedToken=(p,name,group,high)=>p.locator('.jr-crows-widget').getByRole('button',{name:name+' · '+group+' · '+(high?'III':'I'),exact:true});
// The two role trials are synchronous, from the same dice call site. A
// persistent global counter also counts unrelated transport/UI RNG; bucket
// by call stack and clear between microtasks, then verify both exact trials.
const sequence=()=>{const buckets=new Map();let clear=false;window.__traitOriginalRandom=Math.random;Math.random=()=>{
 if(!clear){clear=true;queueMicrotask(()=>{buckets.clear();clear=false;});}
 const key=new Error().stack?.split('\n').slice(2,7).join('\n'),i=buckets.get(key)??0;buckets.set(key,i+1);return [.3,.3,.8,.8][i%4];
};};
const restoreRandom=gm=>gm.evaluate(()=>{Math.random=window.__traitOriginalRandom;delete window.__traitOriginalRandom;});
const optionFor=(choice,high)=>choice.locator('[data-crow-role-choice-index]').filter({hasText:high?/9 \+ 9 = 20 · Ступень III$/:/4 \+ 4 = 10 · Ступень I$/});
async function optionIndex(choice,high){
 const option=optionFor(choice,high);await option.waitFor();assert.equal(await option.count(),1);const index=Number(await option.getAttribute('data-crow-role-choice-index'));assert.ok(index===0||index===1);return index;
}
async function assertPair(choice){assert.equal(await choice.locator('[data-crow-role-choice-index]').count(),2);assert.notEqual(await optionIndex(choice,false),await optionIndex(choice,true));}

async function exportSnapshot(gm,timeout=18000){
 await gm.locator('[role=tab][data-vtt-tab=settings]').click({timeout});const [file]=await Promise.all([gm.waitForEvent('download',{timeout}),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера',exact:true}).click({timeout})]);
 const snapshot=JSON.parse(await readFile(await file.path(),'utf8')).vttMaster.snapshot;
 assert.ok(snapshot?.recovery?.expedition,`Missing expedition recovery: snapshot=${Object.keys(snapshot??{}).join(',')}, recovery=${Object.keys(snapshot?.recovery??{}).join(',')}`);return snapshot;
}
async function savedSelection(gm,hero,index,high,{camp=false}={}){
 const snapshot=await exportSnapshot(gm),recovery=snapshot.recovery;
 const role=recovery.expedition.procedure.roles.find(r=>r.hero===hero);assert.ok(role);assert.equal(role.roleChoice.selected,index);assert.equal(role.tier,high?3:1);assert.deepEqual(role.faces,high?[9,9]:[4,4]);assert.deepEqual(role.roleChoice.options.map(o=>({tier:o.tier,faces:o.faces,total:o.total})).sort((a,b)=>a.tier-b.tier),[{tier:1,faces:[4,4],total:10},{tier:3,faces:[9,9],total:20}]);
 console.log('SAVED ROLE',JSON.stringify({revision:snapshot.revision,position:snapshot.position,task:role.task,index:role.roleChoice.selected,tier:role.tier,faces:role.faces,navigation:recovery.expedition.navigation?.lost,rest:recovery.expedition.procedure.rest?.phase}));
 await tab(gm,'hexcrawl');if(camp)await gm.locator('[data-crows-day-workspace][data-crows-day-page=camp] [data-crow-rest-plan-summary]').waitFor();else await dayBtn(gm,'Роли').click();
 return recovery;
}
async function authoritativeDiagnostics(gm){try{const s=await exportSnapshot(gm,5000),r=s.recovery;return {snapshotKeys:Object.keys(s),recoveryKeys:Object.keys(r),revision:s.revision,position:s.position,roles:r.expedition?.procedure?.roles.map(x=>({hero:x.hero,task:x.task,tier:x.tier,choice:x.roleChoice?.selected,options:x.roleChoice?.options?.map(o=>({tier:o.tier,faces:o.faces,total:o.total}))})),navigation:r.expedition?.navigation,rest:r.expedition?.procedure?.rest?.phase};}catch(e){return {error:String(e)};}}
async function diagnostics(p,label){return p.evaluate(label=>({label,position:document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')??document.querySelector('#position')?.value,page:document.querySelector('[data-crows-day-workspace]')?.getAttribute('data-crows-day-page'),roles:[...document.querySelectorAll('[data-crow-role-row]')].map(x=>x.innerText),choices:[...document.querySelectorAll('[data-crow-role-choice]')].map(x=>({hero:x.getAttribute('data-crow-role-choice'),text:x.innerText})),tokens:[...document.querySelectorAll('.jr-crows-widget [data-party-role]')].map(x=>x.getAttribute('aria-label')),status:document.querySelector('[data-party-status-host]')?.innerText,error:document.querySelector('[role=alert]')?.innerText,body:document.body.innerText.slice(0,2000)}),label).catch(e=>({label,error:String(e)}));}
for(const guideHigh of [0,1]){
 const compass=crypto.randomUUID(),spyglass=crypto.randomUUID(),spec=(name,owner,trait,item,id)=>({name,owner,traits:{mind:2,agility:2,purchasedTraits:[trait],spentXP:500,xp:500,restedXP:500,slotEntry2:id},items:[{id,name:item,quantity:1,gear:{width:1,stack:item==='Compass'?3:2,itemId:'crow-pt3-item-'+item.toLowerCase(),catalogue:item}}]});
 const {gm,guests:[a,b],close,errors,relay}=await freshR4({heroSpecs:[spec('Ada',0,'trait-travel-2','Compass',compass),spec('Bram',1,'trait-travel-1','Spyglass',spyglass)],guestCount:2,guestViewport:{width:1363,height:936},clearWeather:true});
 const choice=p=>p.locator('[data-crow-role-choice]:visible');
 let stage='assign';
 try{
  for(const p of [a,b])await p.locator('.jr-crows-widget').getByRole('button',{name:'Bram · Без роли',exact:true}).waitFor();
  await rolePane(a,['Ada']);await selectRole(a,'Ada','shortcut');await roleClose(a);
  await rolePane(b,['Bram']);await selectRole(b,'Bram','scoutShelter');await roleClose(b);
  await dayBtn(gm,'Роли').click();await dayBtn(a,'Роли').click();await dayBtn(b,'Роли').click();
  await gm.evaluate(sequence);await rollRole(a,'Ada');await roleRow(a,'Ada').locator('[data-crow-role-choice-waiting]').waitFor();
  await choice(gm).locator('[data-crow-role-choice-index="1"]').waitFor();await assertPair(choice(gm));await restoreRandom(gm);assert.equal(await choice(a).count(),0);assert.equal(await choice(b).count(),0);
  const old=await choice(gm).innerText();await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Роли').click();await choice(gm).locator('[data-crow-role-choice-index="1"]').waitFor();assert.equal(await choice(gm).innerText(),old);
  await Promise.all([a.reload(),b.reload()]);for(const p of [a,b]){await guestReady(p);await dayBtn(p,'Роли').click();}
  await roleRow(a,'Ada').locator('[data-crow-role-choice-waiting]').waitFor();await roleRow(b,'Bram').getByText(/Ожидает:/).waitFor();assert.equal(await choice(a).count(),0);assert.equal(await choice(b).count(),0);
  stage='GM Guide selects tier '+(guideHigh?'III':'I');const guideHero=await choice(gm).getAttribute('data-crow-role-choice'),guideIndex=await optionIndex(choice(gm),guideHigh);
  await optionFor(choice(gm),guideHigh).click();
  await choice(gm).waitFor({state:'detached'});await selectedToken(gm,'Ada','Проводник',guideHigh).waitFor();
  await selectedRole(gm,'Ada',guideHigh).waitFor();console.log('GUIDE UI',JSON.stringify(await diagnostics(gm,'selected')));await savedSelection(gm,guideHero,guideIndex,guideHigh);
  await selectedToken(gm,'Ada','Проводник',guideHigh).waitFor();assert.equal(await choice(gm).count(),0);
  await roleRow(a,'Ada').getByText('Проверено · результат у мастера',{exact:true}).waitFor();
  stage='Scout rolls';await gm.evaluate(sequence);await rollRole(b,'Bram');await choice(b).locator('[data-crow-role-choice-index="1"]').waitFor();await choice(gm).locator('[data-crow-role-choice-index="1"]').waitFor();await assertPair(choice(b));await restoreRandom(gm);assert.equal(await choice(gm).innerText(),await choice(b).innerText());
  await a.reload();await guestReady(a);await dayBtn(a,'Роли').click();await roleRow(a,'Ada').getByText('Проверено · результат у мастера',{exact:true}).waitFor();assert.equal(await choice(a).count(),0);await assertPair(choice(b));
  const scoutOptions=await choice(b).innerText();await b.reload();await guestReady(b);await dayBtn(b,'Роли').click();await choice(b).locator('[data-crow-role-choice-index="1"]').waitFor();assert.equal(await choice(b).innerText(),scoutOptions);
  const camp=guideHigh===1;let draftId;
  if(camp){
   stage='open camp draft before Scout selection';await requestRest(gm);
   for(const p of [a,b]){await dayBtn(p,'Лагерь').click();await p.getByText('Ваш дозор и запасы',{exact:true}).waitFor();}
   await choice(b).waitFor();await choice(gm).waitFor();assert.equal(await choice(a).count(),0);
   const before=(await exportSnapshot(gm)).recovery;assert.equal(before.expedition.procedure.rest?.phase,'draft');draftId=before.expedition.procedure.rest.draftId;assert.ok(draftId);
   assert.equal(before.expedition.procedure.roles.find(r=>r.task==='scoutShelter').roleChoice.selected,undefined);
   await tab(gm,'hexcrawl');await gm.locator('[data-crows-day-workspace][data-crows-day-page=camp] [data-crow-rest-plan-summary]').waitFor();await choice(gm).waitFor();
  }
  const scoutHigh=1-guideHigh;stage='Scout selects tier '+(scoutHigh?'III':'I');const scoutHero=await choice(b).getAttribute('data-crow-role-choice'),scoutIndex=await optionIndex(choice(b),scoutHigh);
  await optionFor(choice(b),scoutHigh).click();await choice(b).waitFor({state:'detached'});
  if(camp){
   // Roles are intentionally unavailable during camp. The actual draft must
   // stay open on all three clients and selection must be committed exactly
   // once before the Ref deliberately cancels it to inspect the role rows.
   await choice(gm).waitFor({state:'detached'});
   for(const p of [a,b]){await p.getByText('Ваш дозор и запасы',{exact:true}).waitFor();assert.equal(await choice(p).count(),0);}
   const after=await savedSelection(gm,scoutHero,scoutIndex,scoutHigh,{camp:true});assert.equal(after.expedition.procedure.rest?.phase,'draft');assert.equal(after.expedition.procedure.rest.draftId,draftId);
   assert.equal(await choice(gm).count(),0);console.log('SAME CAMP DRAFT',draftId);
   stage='GM cancels verified camp, inspect committed role';await dayBtn(gm,'Отменить').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor({state:'detached'});
   for(const p of [a,b])await p.getByText('Ваш дозор и запасы',{exact:true}).waitFor({state:'detached'});
   await dayBtn(gm,'Роли').click();await dayBtn(b,'Роли').click();
  }
  await selectedRole(b,'Bram',scoutHigh).waitFor();
  // Owner's committed response can render before the master's next snapshot.
  // Require the master's actual selected tier, then assert the choice is gone.
  await selectedRole(gm,'Bram',scoutHigh).waitFor();assert.equal(await choice(gm).count(),0);
  const settled=await savedSelection(gm,scoutHero,scoutIndex,scoutHigh);assert.equal(settled.expedition.procedure.rest,undefined);assert.deepEqual(errors,[]);
  console.log('PASS actual Guide GM-only tier '+(guideHigh?'III':'I')+' (index '+guideIndex+') and own Scout tier '+(scoutHigh?'III':'I')+' (index '+scoutIndex+')'+', both exact alternatives survive F5, foreign dice hidden');
 }catch(error){console.log('ROLE TEST FAILURE',JSON.stringify({stage,guideHigh,gm:await diagnostics(gm,'gm'),owner:await diagnostics(a,'guide owner'),scout:await diagnostics(b,'scout owner'),commands:relay.commands.slice(-15),errors,authority:await authoritativeDiagnostics(gm)}));throw error;}finally{await close();}
}

// Direct route confirmation is the fallback when a safe Guide was not prepared.
// It commits the safe result before travel, without a fictitious roll or new guest choice.
{
 const id=crypto.randomUUID();
 const {gm,guests:[a,b],close,errors,relay}=await freshR4({heroSpecs:[{name:'Ada',owner:0,traits:{mind:2,purchasedTraits:['trait-travel-2'],spentXP:500,xp:500,restedXP:500,slotEntry2:id},items:[{id,name:'Compass',quantity:1,gear:{width:1,stack:3,itemId:'crow-pt3-item-compass',catalogue:'Compass'}}]},{name:'Bram',owner:1}],guestCount:2,guestViewport:{width:1363,height:936},clearWeather:true});
 try{
  for(const p of [a,b]){await p.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Без роли',exact:true}).waitFor();await guestPartyAt(p,2,0);}
  await rolePane(a,['Ada']);await selectRole(a,'Ada','normalRoute');await roleClose(a);
  await gm.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник',exact:true}).waitFor();
  await a.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник',exact:true}).waitFor();await a.locator('#map[aria-busy=false] [data-room-layer]').waitFor({state:'attached'});
  await clickVttNeighbor(a,3);await gm.locator('[data-hexcrawl-local-tab=movement]').click();await gm.locator('[data-vtt-confirm]:enabled').click();
  await gm.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник · без броска',exact:true}).waitFor();
  assert.equal(await gm.locator('[data-vtt-party="2,0"]').count(),1);await gm.getByText('Роли готовы · подтвердите путь.',{exact:true}).waitFor();
  await a.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник · без броска',exact:true}).waitFor();
  await b.reload();await guestReady(b);await b.locator('.jr-crows-widget').getByRole('button',{name:'Ada · Проводник',exact:true}).waitFor();
  for(const p of [a,b]){await guestPartyAt(p,2,0);assert.equal(await p.locator('[data-crow-role-choice]:visible').count(),0);assert.equal(await p.locator('[data-crow-role-choice-waiting]:visible').count(),0);}
  // The region fixture starts in the anchored village at public (2,0).
  // Its off-road west step leaves the anchor: the server's new connected
  // knowledge fragment projects actual (1,0) as guest-local (0,0). This is
  // the existing accepted crows-folio arrival rule, not a second map or Lost.
  await gm.evaluate(()=>{Math.random=()=>.99});await gm.locator('[data-vtt-confirm]:enabled').click();await gm.locator('[data-vtt-party="1,0"]').waitFor();
  for(const p of [a,b]){
   await guestPartyAt(p,0,0);await p.locator('.jr-crows-widget').getByRole('img',{name:/Пройдено 1 \/ 3 · Осталось 2/i}).waitFor();await p.locator('#map [data-proposal]').waitFor({state:'detached'});
  }
  assert.equal(relay.commands.filter(c=>c.kind==='propose-route'&&c.status===200).length,1);
  await gm.locator('[data-vtt-proposal]').waitFor({state:'detached'});await gm.locator('[data-vtt-confirm]').waitFor({state:'hidden'});
  const arrived=await exportSnapshot(gm),recovery=arrived.recovery,guide=recovery.expedition.procedure.roles.find(r=>r.task==='normalRoute');
  // Master backup stores confirmed position/revision at snapshot root and
  // the authoritative expedition in recovery. A live proposal is deliberately
  // never portable, so also require its actual UI absence above and on guests.
  assert.deepEqual(arrived.position,{q:1,r:0});assert.ok(Number.isSafeInteger(arrived.revision));assert.deepEqual(recovery.routeHistory.boundary.position,arrived.position);assert.equal(recovery.routeHistory.boundary.revision,arrived.revision);assert.equal(Object.hasOwn(arrived,'proposal'),false);assert.equal(Object.hasOwn(recovery,'proposal'),false);assert.equal(recovery.expedition.day.spent,1);assert.equal(guide.tier,3);assert.equal(guide.faces,undefined);assert.equal(guide.roleChoice,undefined);assert.notEqual(recovery.expedition.navigation?.lost,true);
  console.log('SAFE GUIDE ARRIVAL',JSON.stringify({revision:arrived.revision,master:arrived.position,owner:await diagnostics(a,'owner'),foreign:await diagnostics(b,'foreign'),proposalCommands:relay.commands.filter(c=>c.kind==='propose-route')}));assert.deepEqual(errors,[]);
  console.log('PASS direct safe Guide route preflight, no choice/dice and second confirmation moves');
 }catch(error){console.log('SAFE GUIDE FAILURE',JSON.stringify({gm:await diagnostics(gm,'gm'),owner:await diagnostics(a,'owner'),foreign:await diagnostics(b,'foreign'),commands:relay.commands.slice(-15),errors,authority:await authoritativeDiagnostics(gm)}));throw error;}finally{await close();}
}
