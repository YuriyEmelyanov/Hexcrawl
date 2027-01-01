import assert from 'node:assert/strict';
import {freshR4,btn,heroBundle,tab,recordFrame} from './crows-r4-fixture.mjs';
import {dayBtn,dayText,campConditions,campChecks,setCheckbox,requestRest} from './crows-day-ui.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();
map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'beacon',level:1}]}}};
const hearty=crypto.randomUUID(),wounds={wound1:1,wound3:1,wound7:1};
const {gm,guests:[a,b],errors,close,relay}=await freshR4({map,heroSpecs:[
 {name:'Ada',owner:0,rations:2,traits:{...wounds,slotEntry2:hearty},items:[{id:hearty,name:'Hearty ration',quantity:1,gear:{width:1,stack:6,itemId:'crow-pt3-item-hearty-ration',catalogue:'Hearty ration'}}]},
 {name:'Bram',owner:1,rations:2,traits:wounds},
 {name:'Cleo',owner:1,rations:2,traits:{...wounds,xp:3500,restedXP:3500,spentXP:3000,purchasedTraits:['trait-leverage-1','trait-leverage-4','trait-leverage-8']}}
],guestCount:2});
const amount=(bundle,id)=>bundle.items.filter(r=>r.gear?.itemId===id).reduce((n,r)=>n+(r.rationUnits?r.rationUnits.reduce((a,b)=>a+b,0)/2:r.quantity),0);
try{
 await gm.evaluate(()=>{Math.random=()=>.999});
 const enter=gm.getByRole('button',{name:/^Войти ·/}),leave=gm.getByRole('button',{name:/^Выйти ·/});
 // Explicit initial/ordinary village entry keeps its original World action,
 // while an unrelated guest tab is not stolen.
 if(await leave.count()){await leave.and(gm.locator('button:enabled')).click();await enter.waitFor();}
 await tab(a,'hexcrawl');await tab(b,'chat');
 await enter.and(gm.locator('button:enabled')).click();await leave.waitFor();
 await a.locator('[data-vtt-tab=world][aria-selected=true]').waitFor();
 await b.locator('[data-vtt-tab=chat][aria-selected=true]').waitFor();
 const priorVisits=await Promise.all([a,b].map(p=>p.locator('#point-services').evaluate(e=>e.dataset.visit??'')));
 await leave.and(gm.locator('button:enabled')).click();await enter.waitFor();
 await Promise.all([tab(a,'hexcrawl'),tab(b,'hexcrawl')]);
 await btn(a,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 await a.getByText('Ваш дозор и запасы',{exact:true}).waitFor();await b.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
 // Real GM village entry while the REST DRAFT is active reproduces the old
 // openedVillage focus path, without fabricating a room response.
 await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=movement]').click();
 await enter.and(gm.locator('button:enabled')).click();await leave.waitFor();
 for(const [i,guest] of [a,b].entries()){
  await guest.waitForFunction(previous=>{const current=document.querySelector('#point-services')?.dataset.visit;return !!current&&current!==previous;},priorVisits[i]);
  assert.equal(await guest.locator('[data-vtt-tab=hexcrawl]').getAttribute('aria-selected'),'true');
  await guest.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
 }
 await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=camp]').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 const choice=a.getByRole('combobox',{name:'Тип рациона · Ada',exact:true});await choice.and(a.locator('select:enabled')).waitFor();await choice.selectOption('hearty');
 const extra=a.getByRole('combobox',{name:'Дополнительная рана · Ada 1',exact:true});await extra.and(a.locator('select:enabled')).waitFor();await extra.selectOption('7');
 assert.equal(await b.getByRole('combobox',{name:'Тип рациона · Ada',exact:true}).count(),0);
 await b.locator('[data-crow-food-summary]').filter({hasText:/−½ рациона.*Восстановление 1 раны/}).waitFor();
 await a.locator('[data-crow-food-summary]').filter({hasText:/Сытный.*−1 рацион.*Восстановление 2 ран/}).waitFor();
 const full=b.getByRole('checkbox',{name:'Съесть целый рацион',exact:true});await full.and(b.locator('input:enabled')).waitFor();await full.click();await full.and(b.locator('input:checked:enabled')).waitFor();await full.click();await full.and(b.locator('input:not(:checked):enabled')).waitFor();
 await gm.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>s.getAttribute('aria-label')==='Дополнительная рана · Ada 1'&&s.value==='7'));
 await gm.locator('[data-crow-rest-plan-summary]').getByText(/Рационы 2½/).waitFor();
 await a.locator('[data-crow-food-summary]').first().scrollIntoViewIfNeeded();await b.locator('[data-crow-food-summary]').filter({hasText:/−½ рациона/}).scrollIntoViewIfNeeded();await recordFrame(a,'ration-owner-choice');await recordFrame(b,'ration-half-owner');
 await campConditions(gm);await setCheckbox(gm,'В Миазме',false);await campChecks(gm);
 const confirm=btn(gm,'Подтвердить отдых');await confirm.and(gm.locator('button:enabled')).waitFor();
 await gm.evaluate(()=>{Math.random=()=>.1});await confirm.click();await dayText(gm,'Событие остановило отдых');
 // No reward before completed rest, and the typed debit must survive interruption.
 const before=await heroBundle(a,'Ada');assert.equal(before.hero.crow.wound7,1);assert.equal(amount(before,'crow-pt3-item-hearty-ration'),0);
 await tab(a,'hexcrawl');await btn(gm,'Прервать отдых').click();await gm.locator('[data-crow-rest-interrupted]').getByText(/Еда уже списана, восстановление ещё не произошло/).waitFor();
 await b.locator('[data-crow-guest-interrupted]').getByText(/Cleo.*Еда уже списана: ½ рациона.*Восстановление ещё не произошло/).waitFor();
 assert.equal(await b.locator('[data-crow-guest-rest-receipt]').count(),0);await recordFrame(b,'ration-ux-guest-interrupted');
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Лагерь').click();await dayBtn(gm,'Открыть подготовку отдыха').click();
 await requestRest(gm);await campConditions(gm);await setCheckbox(gm,'В Миазме',false);await campChecks(gm);await dayBtn(gm,'Отключить все').click();await confirm.and(gm.locator('button:enabled')).waitFor();await confirm.click();
 await dayText(gm,'Предыдущий отдых: 3');assert.match(await gm.locator('[data-crow-rest-receipt]').innerText(),/Рационы 2½/);

 // A village POI refresh can select World on just one guest after the
 // authoritative rest result arrives. First wait for both private receipts
 // to exist, then open the real Hexcrawl > Camp panel on each device.
 const receipt=a.locator('[data-crow-guest-rest-receipt]'),bReceipt=b.locator('[data-crow-guest-rest-receipt]');
 const extraResult=receipt.getByText(/Сытный рацион: снято дополнительно 1/),halfResult=bReceipt.getByText(/Cleo.*Рационы ½/);
 await Promise.all([extraResult.waitFor({state:'attached'}),halfResult.waitFor({state:'attached'})]);
 const revealReceipt=async(guest,result)=>{
  const panel=guest.locator('#vtt-panel-hexcrawl'),camp=panel.locator('[data-hexcrawl-local-tab=camp]');
  // Retry navigation only if a concurrent map refresh changed tabs. Never
  // retry the rest command or bypass the actual visible receipt.
  for(let attempt=0;attempt<3;attempt++){
   if(!await result.isVisible()){
    await tab(guest,'hexcrawl');
    try{await panel.waitFor({state:'visible',timeout:3000});await camp.waitFor({state:'visible',timeout:3000});}catch{continue;}
    if(await camp.getAttribute('aria-pressed')!=='true')await camp.click();
   }
   try{await result.waitFor({state:'visible',timeout:3000});return;}catch{}
  }
  await result.waitFor({state:'visible'});
 };
 await revealReceipt(a,extraResult);await revealReceipt(b,halfResult);
 for(const guest of [a,b]){
  assert.equal(await guest.locator('[data-vtt-tab=hexcrawl]').getAttribute('aria-selected'),'true');
  await guest.waitForFunction(()=>{const e=document.querySelector('[data-crow-guest-rest-receipt]'),side=document.querySelector('.side-panel');if(!e||!side)return false;const b=e.getBoundingClientRect(),s=side.getBoundingClientRect();return b.top>=Math.max(0,s.top)-2&&b.bottom<=Math.min(innerHeight,s.bottom)+2;});
  assert.equal(await guest.locator('[data-crow-guest-rest-receipt]').evaluate(e=>Boolean(e.compareDocumentPosition(document.querySelector('[data-crows-day-workspace] [data-party-status-host]'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
 }
 await recordFrame(a,'ration-ux-guest-complete');await recordFrame(b,'ration-ux-half-complete');await recordFrame(gm,'ration-ux-master-complete');
 assert.doesNotMatch(await receipt.innerText(),/Bram|Cleo/);assert.doesNotMatch(await bReceipt.innerText(),/Ada/);
 const ada=await heroBundle(a,'Ada'),bram=await heroBundle(b,'Bram'),cleo=await heroBundle(b,'Cleo');
 assert.equal(ada.hero.crow.wound1,0);assert.equal(ada.hero.crow.wound7,0);assert.equal(ada.hero.crow.wound3,1);
 assert.equal(amount(ada,'crow-pt3-item-hearty-ration'),0);assert.equal(amount(ada,'crow-pt3-item-ration'),2);
 assert.equal(bram.hero.crow.wound1,0);assert.equal(bram.hero.crow.wound3,1);assert.equal(amount(bram,'crow-pt3-item-ration'),1);
 assert.notEqual(cleo.hero.crow.wound1,1);assert.equal(cleo.hero.crow.stamina,7);assert.equal(amount(cleo,'crow-pt3-item-ration'),1.5);
 assert.ok(cleo.items.some(r=>r.rationUnits?.includes(1)));await b.reload();const after=await heroBundle(b,'Cleo');assert.equal(amount(after,'crow-pt3-item-ration'),1.5);
 assert.deepEqual(errors,[]);console.log('PASS actual GM + two mobile guests: mixed food selection, chosen extra wound, private receipt, standard control, Half Portions 1.5 remaining, export/reload.');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('B',(await b.locator('body').innerText()).slice(-3000));throw e;}finally{await close();}
