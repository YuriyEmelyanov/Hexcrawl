import assert from 'node:assert/strict';
import {freshR4} from './crows-r4-fixture.mjs';
import {day,dayBtn} from './crows-day-ui.mjs';
import {VTT_WEATHER,VTT_WEATHER_ICON_VIEWBOX,weatherPresentation} from '../../src/vttWeather.ts';
const assertInk=async(svg,icon)=>{
 assert.equal(await svg.getAttribute('viewBox'),VTT_WEATHER_ICON_VIEWBOX);
 assert.equal(await svg.getAttribute('fill'),'currentColor');
 assert.equal(await svg.getAttribute('fill-rule'),'evenodd');
 assert.equal(await svg.locator('path').count(),1);
 assert.equal(await svg.locator('path').getAttribute('d'),icon);
};

const {gm,guests:[guest],close,errors}=await freshR4({heroSpecs:[{name:'Путник'}],guestCount:1});
try{
 const widget=gm.locator('[data-vtt-weather]:visible');await widget.waitFor();
 const climate=gm.locator('select[data-vtt-climate-control]');
 const chooseClimate=async value=>{
  assert.equal(await climate.count(),0,'season picker hidden outside calendar editor');
  await gm.locator('[data-vtt-calendar] button').filter({hasText:/[0-9]/}).first().click();
  await climate.selectOption(value);
  await gm.locator('.vtt-calendar-editor').getByRole('button',{name:'Сохранить',exact:true}).click();
  await climate.waitFor({state:'detached'});
 };
 assert.equal(await gm.locator('[data-vtt-current-climate]').count(),0);
 await chooseClimate('winter');
 await gm.locator('[data-vtt-current-climate]').filter({hasText:'Зима'}).waitFor();
 await guest.locator('[data-vtt-climate]').filter({hasText:'Зима'}).waitFor();
 const winter=weatherPresentation('clear','winter').icon;
 await assertInk(widget.locator('svg'),winter);
 await assertInk(guest.locator('[data-vtt-weather] svg'),winter);
 await chooseClimate('spring');await guest.locator('[data-vtt-climate]').filter({hasText:'Весна'}).waitFor();
 const spring=weatherPresentation('clear','spring').icon;assert.notEqual(spring,winter);
 await assertInk(widget.locator('svg'),spring);
 await assertInk(guest.locator('[data-vtt-weather] svg'),spring);
 assert.equal(await guest.locator('[data-vtt-weather-penalty]').count(),0);
 await chooseClimate('');await gm.locator('[data-vtt-current-climate]').waitFor({state:'detached'});await guest.waitForFunction(()=>document.querySelector('[data-vtt-weather]')?.getAttribute('aria-label')==='Ясно');
 await widget.click();
 const select=gm.locator('[data-vtt-weather-value]');
 await select.selectOption('blizzard');
 const gp=guest.locator('[data-vtt-weather]:visible');
 await gp.locator('[data-vtt-weather-penalty]').filter({hasText:'−2 гекс/день'}).waitFor();
 await assertInk(widget.locator('svg'),VTT_WEATHER.blizzard.icon);await assertInk(gp.locator('svg'),VTT_WEATHER.blizzard.icon);
 assert.equal(await widget.locator('[data-vtt-weather-penalty]').innerText(),'−2 гекс/день');
 assert.match(await widget.getAttribute('aria-label'),/Метель/);
 await gp.click();const detail=guest.locator('#weather-guest-detail');await detail.waitFor();assert.match(await detail.innerText(),/стоянке/);
 await gp.press('Escape');assert.equal(await detail.isVisible(),false);
 await select.selectOption('coldSnap');
 await guest.waitForFunction(()=>document.querySelector('[data-vtt-weather]')?.getAttribute('aria-label')==='Похолодание');
 assert.equal(await gp.locator('[data-vtt-weather-penalty]').count(),0);
 await select.selectOption('rain');await gp.locator('[data-vtt-weather-penalty]').filter({hasText:'−1 гекс/день'}).waitFor();
 await select.selectOption('clear');
 await gm.waitForFunction(()=>document.querySelector('[data-vtt-weather]')?.getAttribute('aria-label')==='Ясно');
 await widget.click();
 await dayBtn(gm,'Встречи').click();
 await day(gm).getByRole('button',{name:'Увеличить EN пути'}).click();await day(gm).getByText('Поправка +1',{exact:true}).waitFor();
 // Actual UI transaction: d10 5, d100 42, d2 odd. The season determines which
 // weather is offered; the guest must still see Clear until the GM accepts it.
 await gm.evaluate(()=>{window.__weatherRandom=Math.random;Math.random=()=>.41;});
 await dayBtn(gm,'Бросить').click();
 const cards=day(gm).locator('.cp-check').filter({hasText:'Непогода'});await cards.nth(1).waitFor();const card=cards.first();
 const apply=card.locator('[data-crow-apply-weather]').first();await apply.waitFor();
 assert.equal(await card.locator('[data-weather-climate]').count(),4);
 assert.equal(await card.locator('[data-weather-climate] svg').count(),4);
 for(const choice of await card.locator('[data-weather-climate]').all()){
  const id=await choice.getAttribute('data-crow-apply-weather');assert.ok(VTT_WEATHER[id]);await assertInk(choice.locator('svg'),VTT_WEATHER[id].icon);
 }
 await gm.evaluate(()=>{Math.random=window.__weatherRandom;delete window.__weatherRandom;});
 assert.equal(await gp.getAttribute('aria-label'),'Ясно');
 const result=await apply.getAttribute('data-crow-apply-weather');
 await apply.click();await card.getByText('Погода принята:',{exact:false}).waitFor();
 await guest.waitForFunction(()=>document.querySelector('[data-vtt-weather]')?.getAttribute('aria-label')!=='Ясно');
 assert.equal(await card.locator('[data-crow-apply-weather]').count(),0);
 await cards.nth(1).locator('[data-crow-apply-weather]').first().click();await cards.nth(1).getByText('Погода принята:',{exact:false}).waitFor();
 await dayBtn(gm,'Лагерь').click();await dayBtn(gm,'Только следующий день без отдыха').click();await dayBtn(gm,'Подтвердить следующий день').click();await dayBtn(gm,'Встречи').click();await day(gm).getByRole('button',{name:'Увеличить EN пути'}).click();await day(gm).getByText('Поправка +1',{exact:true}).waitFor();
 // The next actual encounter applies the configured spring outcome without a
 // choice and without a duplicate roll. Manual weather override still exists.
 await chooseClimate('spring');await guest.locator('[data-vtt-climate]').filter({hasText:'Весна'}).waitFor();
 await gm.evaluate(()=>{window.__weatherRandom=Math.random;Math.random=()=>.41;});
 await dayBtn(gm,'Бросить').click();
 const automatic=day(gm).locator('.cp-check').filter({hasText:'Погода применена автоматически:'}).first();
 await automatic.waitFor();await gm.evaluate(()=>{Math.random=window.__weatherRandom;delete window.__weatherRandom;});
 assert.equal(await automatic.locator('[data-crow-apply-weather]').count(),0);
 await guest.locator('[data-vtt-weather-penalty]').filter({hasText:'−1 гекс/день'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS OSR weather widget + actual weather encounter with GM choice, no prior disclosure:',result);
}finally{await close()}
