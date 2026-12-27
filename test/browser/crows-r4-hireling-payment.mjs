import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle,recordFrame,btn} from './crows-r4-fixture.mjs';

// Import a deterministic, valid canonical coin purse. A similarly named custom
// item is intentionally NOT currency, and must never fund the wage.
const purse=crypto.randomUUID(), money=crypto.randomUUID(), fakeGold=crypto.randomUUID();
const owners=[
 {name:'Лада',owner:0,rations:6,traits:{slotEntry2:fakeGold},items:[{id:fakeGold,name:'gc',quantity:35,gear:{width:1,stack:500}}]},
 {name:'Борис',owner:1,rations:3,traits:{slotEntry2:purse},items:[{id:purse,name:'Coin purse',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-coin-purse',catalogue:'Coin purse',coinPurse:true}},{id:money,name:'gc',quantity:13,containedIn:purse}]}
];
const {gm,guests:[lada,boris],errors,close}=await freshR4({heroSpecs:owners});
const click=(p,s)=>btn(p,s).click();
const wageSelect=gm.getByLabel('Плательщик · Глеб');
const confirm=btn(gm,'Подтвердить оплату');
const screenshot=(p,s)=>recordFrame(p,'r4-hireling-payment-'+s);
const canonicalBalance=b=>{
 const p=b.items.find(x=>x.gear?.itemId==='crow-pt3-item-coin-purse');
 assert.ok(p&&p.quantity===1&&p.gear.coinPurse,'canonical purse survives and has correct catalogue');
 return b.items.filter(x=>x.containedIn===p.id&&x.name==='gc').reduce((n,x)=>n+x.quantity,0);
};
const visibleWageReceipt=async()=>{
 const tab=gm.getByRole('button',{name:'Итоги предыдущего дня',exact:true});
 if(await tab.getAttribute('aria-pressed')!=='true')await tab.click();
 const day=gm.locator('.cp-camp-detail:visible').filter({hasText:'Глеб · 10 gc · Оплачено'});
 await day.getByText('Глеб · 10 gc · Оплачено',{exact:true}).waitFor();
 assert.equal(await day.getByText('Глеб · 10 gc · Оплачено',{exact:true}).count(),1);
};
try {
 await tab(gm,'characters');await click(gm,'Добавить персонажа');await click(gm,'Нанять спутника');
 const form=gm.locator('[data-hireling-form]');
 await form.getByLabel('Предельная мощь (казармы)').selectOption('2');
 await form.getByLabel('Специальность').selectOption('family:torchbearer');
 await form.getByLabel('Имя (необязательно)').fill('Глеб');
 await form.getByLabel('Игрок').selectOption({label:'Игрок 1'});await click(gm,'Нанять');
 await tab(lada,'characters');await btn(lada,'Глеб').waitFor();
 await tab(boris,'characters');assert.equal(await btn(boris,'Глеб').count(),0,'other guest has no hench sheet');
 assert.equal(canonicalBalance(await heroBundle(boris,'Борис')),13);
 // Provision the companion through the regular guest sheet, not through state injection.
 await tab(lada,'characters');await click(lada,'Глеб');await click(lada,'Игра');
 await click(lada,'Добавить в позицию 04');await lada.getByRole('textbox',{name:'Название'}).fill('Ration');
 await lada.getByText('Рацион',{exact:true}).click();await lada.getByRole('spinbutton',{name:'Количество'}).fill('3');await click(lada,'Добавить вещь');
 await lada.getByText('Рацион ×3',{exact:true}).waitFor();
 await tab(gm,'hexcrawl');await tab(lada,'hexcrawl');await tab(boris,'hexcrawl');
 console.log('setup complete; requesting camp');
 await click(lada,'Разбить лагерь');await btn(gm,'Подтвердить отдых').waitFor();
 const plan=gm.locator('[data-camp-detail=checks]');
 if(await plan.getAttribute('aria-pressed')!=='true')await plan.click();
 // The GM explicitly excludes the optional rolls; wage evidence is independent
 // from randomly chosen night events and does not rely on fixed RNG.
 for(const row of await gm.locator('.cp-plan-row input[type=checkbox]').all())if(await row.isChecked())await row.click();
 console.log('confirming camp');
 await click(gm,'Подтвердить отдых');
 await gm.getByText('Жалованье наёмникам · 1',{exact:true}).waitFor();
 assert.equal(await lada.getByLabel('Плательщик · Глеб').count(),0);
 assert.equal(await boris.getByLabel('Плательщик · Глеб').count(),0);
 assert.equal(await btn(lada,'Подтвердить оплату').count(),0);
 assert.equal(await btn(boris,'Подтвердить оплату').count(),0);
 await wageSelect.locator('option').filter({hasText:'Лада · 0 gc'}).waitFor({state:'attached'});
 await wageSelect.locator('option').filter({hasText:'Борис · 13 gc'}).waitFor({state:'attached'});
 assert.equal(await wageSelect.locator('option:checked').innerText(),'Борис · 13 gc','one solvent wallet suggested, no automatic debit');
 await wageSelect.selectOption({label:'Лада · 0 gc'});
 await gm.getByText('Не хватает монет: 10 gc',{exact:true}).waitFor();
 assert.equal(await confirm.isEnabled(),false,'insufficient funds must disable payment');
 await screenshot(gm,'insufficient');
 const before=await heroBundle(boris,'Борис');assert.equal(canonicalBalance(before),13,'rest has not silently paid wages');
 await tab(boris,'hexcrawl');
 await wageSelect.selectOption({label:'Борис · 13 gc'});
 assert.equal(await confirm.isEnabled(),true);
 await screenshot(gm,'ready');
 console.log('paying canonical purse');
 await confirm.click();
 await gm.getByText('Жалованье наёмникам · 1',{exact:true}).waitFor({state:'detached'});
 await visibleWageReceipt();await screenshot(gm,'paid');
 await tab(boris,'characters');await click(boris,'Борис');await click(boris,'Игра');
 await boris.getByRole('button',{name:/Кошель.*3 \/ 500 зм/}).waitFor();
 assert.equal(canonicalBalance(await heroBundle(boris,'Борис')),3,'exactly ten canonical coins deducted');
 await screenshot(boris,'purse-3');
 const l=await heroBundle(lada,'Лада');assert.equal(l.items.find(x=>x.name==='gc'&&!x.containedIn).quantity,35,'uncontained custom money remains untouched');
 await gm.reload();await boris.reload();await lada.reload();await tab(gm,'hexcrawl');await click(gm,'Лагерь');
 await visibleWageReceipt();assert.equal(await confirm.count(),0,'settled wage cannot be paid twice');
 assert.equal(await wageSelect.count(),0);await screenshot(gm,'paid-f5');
 await tab(boris,'characters');await click(boris,'Борис');await click(boris,'Игра');
 await boris.getByRole('button',{name:/Кошель.*3 \/ 500 зм/}).waitFor();assert.equal(canonicalBalance(await heroBundle(boris,'Борис')),3,'F5 preserves exact payment');
 await tab(lada,'characters');assert.equal(await btn(lada,'Борис').count(),0,'foreign hero sheet remains private');
 const l2=await heroBundle(lada,'Лада');assert.equal(l2.items.find(x=>x.name==='gc'&&!x.containedIn).quantity,35);
 await tab(lada,'hexcrawl');await tab(boris,'hexcrawl');
 for(const p of [lada,boris]){
  assert.equal(await p.getByLabel('Плательщик · Глеб').count(),0);
  assert.equal(await btn(p,'Подтвердить оплату').count(),0);
  assert.equal(await p.getByText('Глеб · 10 gc · Оплачено',{exact:true}).count(),0);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS wages: canonical purse 13→3, insufficient custom 35gc excluded, no automatic debit on rest, one GM receipt, no repeat after F5, two guests see no wage controls and foreign sheet private; no page errors.');
}catch(e){console.error('FAIL',e);console.log('GM',await gm.locator('body').innerText());console.log('LADA',await lada.locator('body').innerText());console.log('BORIS',await boris.locator('body').innerText());await screenshot(gm,'failure');process.exitCode=1;}
finally{await close();}
