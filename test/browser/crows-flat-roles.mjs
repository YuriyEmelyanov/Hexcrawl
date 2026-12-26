import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {day,dayBtn,rolePane,selectRole,roleClose,roleRow,rollRole} from './crows-day-ui.mjs';
const {gm,guests:[a,b],errors,close}=await freshR4({heroSpecs:[{name:'Ada',owner:0},{name:'Bor',owner:1},{name:'Cleo',owner:0}],guestCount:2});
const row=(p,n)=>roleRow(p,n), result=(p,n)=>row(p,n).locator('.cp-role-result'), table=p=>day(p).locator('[data-crow-role-table]');
async function assign(p,name,task){await rolePane(p,[name]);await selectRole(p,name,task);await roleClose(p)}
try {
 await assign(a,'Ada','shortcut');await assign(b,'Bor','scoutShelter');await assign(a,'Cleo','forage');
 for(const p of [gm,a,b])await dayBtn(p,'Роли').click();
 await row(gm,'Ada').getByText('Срезать путь',{exact:true}).waitFor();await row(gm,'Bor').getByText('Искать укрытие',{exact:true}).waitFor();await row(gm,'Cleo').getByText('1 рацион',{exact:true}).waitFor();
 assert.equal(await table(gm).locator('tbody tr').count(),3);assert.equal(await table(gm).locator('details, summary').count(),0);assert.equal(await table(gm).locator('.cp-roll-role').count(),1);assert.equal(await row(gm,'Cleo').locator('button').count(),0);
 assert.equal(await table(a).locator('tbody tr').count(),2);assert.equal(await row(a,'Bor').count(),0);assert.equal(await table(b).locator('tbody tr').count(),1);
 await gm.evaluate(()=>{Math.random=()=>.9});await rollRole(a,'Ada');await row(a,'Ada').getByText('Проверено · результат у мастера',{exact:true}).waitFor();assert.equal(await row(a,'Ada').locator('.cp-result-dice').count(),0);await result(gm,'Ada').waitFor();await result(gm,'Ada').hover();await row(gm,'Ada').getByRole('tooltip').waitFor();assert.match(await row(gm,'Ada').getByRole('tooltip').innerText(),/2d10 · 10 \+ 10/);
 await rollRole(b,'Bor');await result(b,'Bor').waitFor();assert.equal(await row(b,'Ada').count(),0);await result(b,'Bor').focus();await row(b,'Bor').getByRole('tooltip').waitFor();await result(b,'Bor').click();assert.equal(await result(b,'Bor').getAttribute('aria-expanded'),'true');assert.match(await row(b,'Bor').getByRole('tooltip').innerText(),/2d10/);
 for(const [width,height] of [[320,568],[568,320],[390,844],[1363,936]]){await gm.setViewportSize({width,height});assert(await table(gm).evaluate(t=>t.scrollWidth<=t.clientWidth+1));assert(await table(gm).getByRole('columnheader',{name:'Результат',exact:true}).isVisible())}
 await gm.reload();await tab(gm,'hexcrawl');await dayBtn(gm,'Роли').click();await result(gm,'Ada').waitFor();await result(gm,'Bor').waitFor();assert.equal(await table(gm).locator('.cp-roll-role').count(),0);assert.deepEqual(errors,[]);
 console.log('PASS flat role rows, no role disclosures, next risky roll only, deterministic result, own non-guide dice via keyboard/touch, guide secrecy, F5 and phone fit.');
} finally {await close()}
