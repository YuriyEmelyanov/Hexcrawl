import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {day,dayBtn,dayText,rolePane,roleField,roleSave,roleClose,roleRow,selectRole} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
for(const tier of [2,3]){
 const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[{name:'Ada',owner:0,rations:2,traits:{mind:3}},{name:'Bram',owner:1,rations:2}],guestCount:2,guestViewport:{width:1363,height:936},clearWeather:true});
 const rejected='НЕДОСТУПНЫЙ МЕДВЕДЬ',target='ПЕЩЕРНЫЙ МЕДВЕДЬ',timing='GM PRIVATE TIME '+tier;
 const roll=()=>roleRow(a,'Ada').getByRole('button',{name:'Проверить роль · Ada',exact:true});
 const panel=()=>day(gm).locator('[data-crow-track-encounter]');
 async function assign(text){
  await rolePane(a,['Ada']);await roleField(a,'Ada').selectOption('track');
  const input=a.getByRole('textbox',{name:'Искомое существо',exact:true});await input.fill(text);await roleSave(a).click();await roleField(a,'Ada').waitFor({state:'detached'});await roleClose(a);
  await dayBtn(a,'Роли').click();await dayBtn(gm,'Роли').click();
 }
 try{
  await assign(rejected);
  await rolePane(b,['Bram']);await selectRole(b,'Bram','normalRoute');await roleClose(b);
  await dayBtn(b,'Роли').click();await roleRow(gm,'Bram').getByText('Обычный путь',{exact:true}).waitFor();
  await roleRow(gm,'Ada').locator('[data-crow-track-approval=pending]').waitFor();
  assert.equal(await roll().count(),0);
  assert.doesNotMatch(await day(b).innerText(),/НЕДОСТУПНЫЙ МЕДВЕДЬ/);
  await roleRow(gm,'Ada').getByRole('button',{name:'Отклонить цель',exact:true}).click();
  await roleRow(a,'Ada').locator('[data-crow-track-approval=rejected]').waitFor();
  assert.equal(await roll().count(),0);
  await a.reload();await tab(a,'hexcrawl');await dayBtn(a,'Роли').click();
  await roleRow(a,'Ada').locator('[data-crow-track-approval=rejected]').waitFor();
  await assign(target);
  await roleRow(gm,'Ada').locator('[data-crow-track-approval=pending]').filter({hasText:target}).waitFor();
  assert.equal(await roll().count(),0);
  await gm.evaluate(t=>{Math.random=()=>t===2?.55:.999},tier);
  await roleRow(gm,'Ada').getByRole('button',{name:'Согласовать цель',exact:true}).click();
  await roll().waitFor();await roll().click();await roll().waitFor({state:'detached'});
  await roleRow(a,'Ada').locator('.cp-role-result').filter({hasText:tier===2?'Ступень II':'Ступень III'}).waitFor();
  await dayBtn(gm,'Встречи').click();await panel().filter({hasText:target}).waitFor();
  const checks=day(gm).locator('.cp-section').filter({hasText:'Встречи в пути'});await checks.waitFor();
  for(let i=0;i<2;i++){await checks.getByRole('button',{name:'Пропустить (решение мастера)',exact:true}).click();await gm.waitForFunction(n=>document.querySelectorAll('.cp-check').length>=n,i+1);}
  if(tier===3){await tab(a,'hexcrawl');await clickVttNeighbor(a,3);await gm.locator('[data-vtt-confirm]').waitFor();await dayBtn(gm,'Встречи').click();}
  const dest=tier===2?'3,0':'1,0';
  await panel().getByRole('combobox',{name:'Гекс встречи'}).selectOption(dest);
  await panel().getByRole('textbox',{name:'Когда / подробности встречи'}).fill(timing);
  await panel().getByRole('button',{name:'Запланировать',exact:true}).click();
  await panel().locator('[data-crow-track-plan]').filter({hasText:timing}).waitFor();
  assert.equal(await panel().getByRole('button',{name:'Встреча разыграна на этом гексе'}).isDisabled(),true);
  assert.equal(await a.locator('[data-crow-track-encounter]').count(),0);assert.equal(await b.locator('[data-crow-track-encounter]').count(),0);
  assert.doesNotMatch(await a.locator('body').innerText(),/GM PRIVATE TIME/);assert.doesNotMatch(await b.locator('body').innerText(),/ПЕЩЕРНЫЙ МЕДВЕДЬ|GM PRIVATE TIME/);
  await gm.reload();await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();
  await panel().locator('[data-crow-track-plan]').filter({hasText:timing}).waitFor();
  // Reloading the GM temporarily tears down the guest relay. Reconnect both
  // clients and require the current role/interactive map, not a stale shell.
  await Promise.all([a.reload(),b.reload()]);
  for(const guest of [a,b]){
   await tab(guest,'hexcrawl');await guest.locator('#map[aria-busy=false]').waitFor();
   await guest.waitForFunction(()=>!!document.querySelector('[data-room-layer]')?.getScreenCTM()&&!!document.querySelector('#position')?.value);
   assert.equal(await guest.locator('[data-crow-track-encounter]').count(),0);
   assert.doesNotMatch(await guest.locator('body').innerText(),/GM PRIVATE TIME/);
  }
  await dayBtn(a,'Роли').click();await roleRow(a,'Ada').locator('.cp-role-result').filter({hasText:tier===2?'Ступень II':'Ступень III'}).waitFor();
  if(tier===2){await clickVttNeighbor(a,0);}
  await day(gm).locator('[data-hexcrawl-local-tab=movement]').click();await gm.locator('[data-vtt-confirm]:enabled').waitFor();await gm.locator('[data-vtt-confirm]:enabled').click();
  await gm.locator('[data-vtt-party="'+dest+'"]').waitFor();for(const guest of [a,b])await guest.getByText('Ada, Bram Пройдено 1 · осталось 2',{exact:true}).first().waitFor();
  await day(gm).locator('[data-hexcrawl-local-tab=camp]').click();assert.equal(await dayBtn(gm,'Только следующий день без отдыха').isDisabled(),true);
  await dayBtn(gm,'Встречи').click();
  await panel().getByRole('button',{name:'Встреча разыграна на этом гексе'}).click();
  await panel().locator('[data-crow-track-plan]').filter({hasText:'Разыграно'}).waitFor();
  assert.equal(await panel().getByRole('button',{name:'Встреча разыграна на этом гексе'}).count(),0);
  await gm.reload();await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();await panel().locator('[data-crow-track-plan]').filter({hasText:'Разыграно'}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS actual target rejection/reselection, approval, tier '+tier+', private planned hex/time, movement and resolved encounter survive reload; both guests isolated');
 }catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('A',(await a.locator('body').innerText()).slice(-3000));throw e;}finally{await close();}
}
