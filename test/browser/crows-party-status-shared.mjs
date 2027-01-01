import assert from 'node:assert/strict';
import {freshR4,party,recordFrame} from './crows-r4-fixture.mjs';
import {selectRole,roleField,day,dayBtn} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.biomeOverrideByHexKey={};map.map.regions.forEach(r=>{r.heightLevel=1;r.biomeId='open_plains'});map.map.roads=[];map.map.rivers=[];map.map.crossings=[];
const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[{name:'Ada',owner:0},{name:'Bram',owner:1}],map,guestCount:2,clearWeather:true});
const panel=p=>p.locator('[data-party-panel-status]');
const row=(p,s)=>panel(p).locator('.jr-next-step').filter({hasText:s});
const open=async p=>{await p.locator('[data-party-widget]').click();await party(p).waitFor()};
const shut=async p=>party(p).getByRole('button',{name:'Закрыть',exact:true}).click();
const prompt=async(p,text)=>row(p,text).waitFor();
const campAction='Разбить лагерь';
const setTerrain=async n=>{await panel(gm).getByRole('button',{name:'Настроить переход',exact:true}).click();if(n===0)await party(gm).getByRole('button',{name:'Местность · сброс',exact:true}).click();else for(let i=0;i<Math.abs(n);i++)await party(gm).getByRole('button',{name:'Местность '+(n>0?'+':'−'),exact:true}).click();await party(gm).getByRole('button',{name:'Применить',exact:true}).click();await shut(gm)};
const setRange=async n=>{await panel(gm).getByRole('button',{name:'Настроить переход',exact:true}).click();const dial=party(gm).locator('.cr-dial').filter({hasText:'Гексов на день'});if(await party(gm).getByRole('button',{name:'Гексов на день · сброс',exact:true}).isEnabled()===false)await party(gm).getByRole('button',{name:'Гексов на день +',exact:true}).click();let current=Number(await dial.locator('b').innerText());while(current!==n){await party(gm).getByRole('button',{name:'Гексов на день '+(current>n?'−':'+'),exact:true}).click();current=Number(await dial.locator('b').innerText())}await party(gm).getByRole('button',{name:'Применить',exact:true}).click();await shut(gm)};
const identical=async p=>{
 await open(p);
 // Read both surfaces within one DOM snapshot, rather than compare
 // different attendance/role revisions between sequential locator reads.
 const result=await p.evaluate(()=>{
  const dialog=document.querySelector('dialog.jr-dialog[open]'),panel=document.querySelector('[data-party-panel-status]');
  const read=root=>({steps:root.querySelector('[data-party-next-steps]').textContent.trim(),trail:root.querySelectorAll('.cr-trail i').length});
  return {dialog:read(dialog),panel:read(panel)};
 });
 assert.equal(result.dialog.steps,result.panel.steps,'identical semantic status; layout-dependent line breaks are not content');
 assert.equal(result.dialog.trail,result.panel.trail);
 await shut(p)
};
try{
 for(const p of [gm,a,b]){
  await panel(p).waitFor();await row(p,'Не назначено 2 из 2').waitFor();
  if(p!==gm)await row(p,'Назначьте роли').getByRole('button').waitFor();
  assert.ok(await panel(p).locator('.cr-trail i').count());assert.equal(await party(p).isVisible(),false);await identical(p);
 }
 assert.equal(await row(gm,'Назначьте роли').getByRole('button').count(),0,'GM is waiting, not assigning player roles');
 // Each guest may receive another hero's attendance revision first. Wait for
 // the local owner's actionable assignment, then assert the unique button.
 for(const p of [a,b]){const own=row(p,'Назначьте роли').getByRole('button');await own.waitFor();assert.equal(await own.count(),1)}
 // The ordinary default can be zero while fast travel is still possible.
 // This is a pace decision, not an obligation to camp; manual camp remains.
 await setTerrain(-2);
 for(const p of [gm,a,b]){
  await panel(p).locator('[data-party-pace-picker] button[title^="1 гекс · EN"]').filter({hasText:"Быстро"}).waitFor();await panel(p).getByText('Выберите темп движения',{exact:true}).waitFor();
  assert.equal(await row(p,'Разбейте лагерь').count(),0,'do not suggest camp before viable pace selection');
  assert.equal(await row(p,'Назначьте роли').count(),0,'pace precedes roles in the zero-default case');
  await dayBtn(p,'Лагерь').click();assert.equal(await dayBtn(p,campAction).count(),1,'manual camp remains during the pace choice');
 }
 // A deliberate slow pace can also give zero: camp now has a single direct
 // action with the established accessible name, not a second raw duplicate.
 await panel(a).getByRole('button',{name:/^Медленно/}).click();
 for(const p of [gm,a,b]){await prompt(p,'Разбейте лагерь');assert.equal(await dayBtn(p,'Лагерь').count(),1);assert.equal(await dayBtn(p,campAction).count(),1);assert.equal(await panel(p).getByText('Выберите темп движения',{exact:true}).count(),0,'chosen zero is not a new obligatory pace decision')}
 await setTerrain(0);await panel(a).getByRole('button',{name:/^Обычно/}).click();await panel(gm).locator('[data-party-pace-picker] button[aria-pressed=true]').filter({hasText:'Обычно'}).waitFor();
 // Deterministic zero-day range: no role roll or movement is needed to
 // expose the camp action. The navigation remains unambiguous in every client.
 await setRange(0);
 for(const p of [gm,a,b]){await prompt(p,'Разбейте лагерь');assert.equal(await dayBtn(p,'Лагерь').count(),1,'one unambiguous Camp navigation tab');await dayBtn(p,'Лагерь').click();assert.equal(await dayBtn(p,'Разбить лагерь').count(),1,'one usable Camp action, conventional or contextual')}
 assert.equal(await row(gm,'Разбейте лагерь').getByRole('button').count(),0,'GM is waiting for player initiative');
 for(const p of [a,b]){assert.equal(await row(p,'Разбейте лагерь').getByRole('button',{name:campAction,exact:true}).count(),1);assert.equal(await day(p).locator('.cp-camp-request').isVisible(),false,'raw duplicate hidden in Camp tab only with actual equivalent action')}
 await identical(a);await row(a,'Разбейте лагерь').getByRole('button',{name:campAction,exact:true}).click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();await dayBtn(a,'Отменить заявку').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor({state:'detached'});
 await setRange(1);
 await row(a,'Назначьте роли').getByRole('button').click();await roleField(a,'Ada').waitFor();await selectRole(a,'Ada','supportAll');await party(a).waitFor({state:'hidden'});
 await row(b,'Назначьте роли').getByRole('button').click();await roleField(b,'Bram').waitFor();await selectRole(b,'Bram','shortcut');await party(b).waitFor({state:'hidden'});
 await row(gm,'Пройдите проверки').waitFor();assert.equal(await row(gm,'Пройдите проверки').getByRole('button').count(),0);await dayBtn(gm,'Роли').click();assert.ok(await day(gm).locator('.cp-roll-role').first().isVisible(),'GM retains explicit manual role action even while the status waits for players');await dayBtn(gm,'Встречи').click();assert.ok(await day(gm).locator('[data-crow-travel-roll]').isVisible(),'manual check remains available before contextual action');
 await panel(a).getByRole('button',{name:'Проверить роль · Ada',exact:true}).waitFor();assert.match(await row(a,'Пройдите проверки').innerText(),/Помощники.*Проводник/s);assert.equal(await panel(b).getByRole('button',{name:'Проверить роль · Bram',exact:true}).count(),0);
 await gm.evaluate(()=>{window.__statusRand=Math.random;Math.random=()=>.999});
 await panel(a).getByRole('button',{name:'Проверить роль · Ada',exact:true}).click();await panel(b).getByRole('button',{name:'Проверить роль · Bram',exact:true}).waitFor();assert.equal(await party(a).isVisible(),false);
 await panel(a).getByRole('button',{name:'Проверить роль · Ada',exact:true}).waitFor({state:'detached'});await row(a,'Пройдите проверки').waitFor();assert.equal(await row(a,'Пройдите проверки').getByRole('button').count(),0,'A waits for B without a foreign roll control');assert.equal(await row(a,'Проложите путь').count(),0,'A cannot see a false next phase after rolling own role');await identical(a);
 await open(b);await party(b).getByRole('button',{name:'Проверить роль · Bram',exact:true}).click();
 await party(b).getByRole('button',{name:'Проверить роль · Bram',exact:true}).waitFor({state:'detached'});await shut(b);
 await row(gm,'Мастер определяет случайные встречи').waitFor();assert.equal(await dayBtn(gm,'Бросить').count(),1,'one equivalent visible travel roll');assert.equal(await day(gm).locator('[data-crow-travel-roll]').isVisible(),false);assert.ok(await dayBtn(gm,'Пропустить (решение мастера)').isVisible());
 await row(gm,'Мастер определяет случайные встречи').getByRole('button',{name:'Бросить',exact:true}).click();
 await panel(gm).locator('[data-party-no-encounters]').waitFor();
 assert.equal(await panel(a).locator('[data-party-encounters],[data-party-no-encounters]').count(),0);
 await day(gm).getByText(/Встречи в пути · 2\/2/).waitFor();
 await prompt(gm,'Проложите путь');assert.equal(await row(gm,'Проложите путь').getByRole('button').count(),0,'GM waits for path');
 await prompt(a,'Проложите путь');await row(a,'Проложите путь').getByRole('button',{name:'На карте',exact:true}).click();await clickVttNeighbor(a,3);
 await prompt(gm,'Мастер подтверждает путь');await prompt(a,'Мастер подтверждает путь');assert.equal(await row(a,'Мастер подтверждает путь').getByRole('button').count(),0);
 await row(gm,'Мастер подтверждает путь').getByRole('button',{name:'Подтвердить',exact:true}).click();
 await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});
 await prompt(gm,'Разбейте лагерь');await prompt(a,'Разбейте лагерь');assert.equal(await row(gm,'Разбейте лагерь').getByRole('button').count(),0);assert.ok(await day(gm).locator('.cp-camp-request').isVisible(),'GM retains manual camp control');if(await day(a).getAttribute('data-crows-day-page')!=='camp')assert.equal(await day(a).locator('.cp-camp-request').isVisible(),false,'guest contextual camp action replaces generic duplicate');
 await identical(a);await recordFrame(gm,'party-status-shared-gm');await recordFrame(a,'party-status-shared-guest');
 await row(a,'Разбейте лагерь').getByRole('button',{name:campAction,exact:true}).click();
 await gm.locator('[data-crow-rest-plan-summary]').waitFor();await prompt(a,'Определите занятия на отдыхе');await prompt(gm,'Определите занятия на отдыхе');
 assert.equal(await row(gm,'Определите занятия на отдыхе').getByRole('button').count(),0,'GM is waiting for personal rest choices');assert.equal(await row(a,'Завершите отдых').getByRole('button').count(),0,'guest cannot confirm rest for others');
 assert.equal(await panel(gm).locator('.cr-trail').count(),0,'camp hides daily passage');
 await identical(a);await row(gm,'Завершите отдых').getByRole('button',{name:'Подтвердить',exact:true}).waitFor();
 await row(gm,'Завершите отдых').getByRole('button',{name:'Подтвердить',exact:true}).click();
 await gm.waitForFunction(()=>!document.querySelector('[data-crow-rest-plan-summary]'));

 assert.deepEqual(errors,[]);
 console.log('PASS shared closed-panel/modal status, private personal role actions, GM-only encounters and confirmation, guest route/camp and actual exhaustion');
}finally{await close()}

// A normal guide and danger scout modify the visible daily arithmetic as
// soon as chosen, with no roll or irreversible role lock. Both clients
// receive the aggregate, but never the other player's hidden role details
// or the GM's encounter categories.
{
 const {gm,guests:[a,b],errors,close}=await freshR4({heroSpecs:[{name:'Ada',owner:0},{name:'Bram',owner:1}],guestCount:2,clearWeather:true});
 try {
  for(const p of [gm,a,b])await panel(p).locator('.cr-trail i').nth(1).waitFor();
  await panel(a).getByRole('button',{name:/^Быстро/}).click();
  for(const p of [gm,a,b])await panel(p).locator('[data-party-travel-meta]').filter({hasText:'Быстро'}).waitFor();
  await panel(b).getByRole('button',{name:/^Обычно/}).click();
  for(const p of [gm,a,b])await panel(p).locator('[data-party-travel-meta]').filter({hasText:'Обычно'}).waitFor();
  await row(a,'Назначьте роли').getByRole('button').click();await selectRole(a,'Ada','normalRoute');
  for(const p of [gm,a,b])await panel(p).locator('.cr-trail i').nth(2).waitFor();
  await gm.locator('.jr-crows-widget [data-party-role-effect][title="+1 гекс"]').waitFor();
  assert.equal(await b.locator('.jr-crows-widget [data-party-role-effect][title="+1 гекс"]').count(),0);
  await row(b,'Назначьте роли').getByRole('button').click();await selectRole(b,'Bram','scoutDanger');
  for(const p of [gm,a,b])await panel(p).locator('[data-party-travel-meta]').filter({hasText:'EN 4→3'}).waitFor();
  await gm.locator('.jr-crows-widget [data-party-role-effect][title="EN пути −1"]').waitFor();
  await gm.locator('[data-vtt-weather]:visible').click();await gm.locator('[data-vtt-weather-value]').selectOption('rain');
  for(const p of [gm,a,b])await panel(p).locator('[data-party-travel-modifiers]').filter({hasText:'−1'}).waitFor();
  assert.equal(await panel(gm).locator('.cr-trail i').count(),2);
  assert.equal(await gm.locator('[data-party-widget] .cr-trail i').count(),2);
  await gm.evaluate(()=>{window.__calcRng=Math.random;Math.random=()=>0});
  await row(gm,'Мастер определяет случайные встречи').getByRole('button',{name:'Бросить',exact:true}).click();
  await panel(gm).locator('[data-party-encounters] .jr-encounter-row').nth(1).waitFor();
  await gm.evaluate(()=>{Math.random=window.__calcRng;delete window.__calcRng});
  assert.equal(await panel(gm).locator('[data-party-encounters] .jr-encounter-row').count(),2);
  assert.equal(await panel(a).locator('[data-party-encounters],[data-party-no-encounters]').count(),0);
  assert.equal(await panel(b).locator('[data-party-encounters],[data-party-no-encounters]').count(),0);
  await panel(gm).locator('[data-party-encounters] .jr-encounter-row').nth(1).getByRole('button',{name:/Разыграть встречу/}).click();
  await gm.waitForFunction(()=>document.activeElement?.getAttribute('data-crow-encounter-index')==='1');
  assert.equal(await day(gm).locator('.cp-check').count(),2);
  assert.deepEqual(errors,[]);
  console.log('PASS pace selection and graphic base/total; no-roll guide/scout immediate, named weather modifier; one GM roll, both hidden hits, second encounter focused.');
 }finally{await close()}
}
