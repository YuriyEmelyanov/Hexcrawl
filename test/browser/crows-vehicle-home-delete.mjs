import assert from 'node:assert/strict';
import {freshR4,tab,btn} from './crows-r4-fixture.mjs';
const {gm,guests:[a,b],errors,close}=await freshR4({heroSpecs:[{name:'Ada',owner:0,rations:0},{name:'Bram',owner:1,rations:0}],guestCount:2,clearWeather:true});
const sheet=gm.locator('.crow-pet-pane');
const place=()=>sheet.getByRole('combobox',{name:'Место транспорта'});
const selectOwner=async()=>{await tab(gm,'characters');await btn(gm,'Bram').click();await gm.locator('[data-section=pets]').click();await place().waitFor()};
const attemptDelete=async()=>{await tab(gm,'characters');await btn(gm,'Ada').click();await gm.getByRole('button',{name:'Управление удалением персонажа'}).click();await btn(gm,'Удалить навсегда').click();await btn(gm,'Да, удалить навсегда').click()};
try{
 await tab(gm,'characters');await btn(gm,'Bram').click();await gm.locator('[data-section=pets]').click();
 await sheet.getByRole('button',{name:'＋ Транспорт'}).click();await sheet.getByRole('combobox',{name:'Тип транспорта'}).selectOption('vehicle:canoe');await btn(gm,'Добавить').click();await place().waitFor();
 const home=await place().locator('option').filter({hasText:'Дом Ada'}).getAttribute('value');assert.ok(home);await place().selectOption(home);
 await place().locator('option:checked').filter({hasText:'Дом Ada'}).waitFor({state:'attached'});
 await attemptDelete();await gm.getByRole('status').filter({hasText:'Сначала перенесите вещи, питомцев и транспорт из схронов'}).waitFor();
 await btn(gm,'Ada').waitFor();await gm.reload();await selectOwner();assert.equal(await place().inputValue(),home,'parking and room survive attempted deletion and reload');
 await place().selectOption('');await place().locator('option:checked[value=""]').waitFor({state:'attached'});
 await attemptDelete();await btn(gm,'Ada').waitFor({state:'detached'});await selectOwner();assert.equal(await place().inputValue(),'');
 await gm.reload();await selectOwner();assert.equal(await btn(gm,'Ada').count(),0);assert.equal(await place().inputValue(),'');assert.deepEqual(errors,[]);
 console.log('PASS GM blocked from deleting foreign-vehicle home, campaign reload preserves vehicle, retrieval permits deletion and second reload.');
} finally {await close()}
