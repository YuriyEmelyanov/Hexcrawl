import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle} from './crows-r4-fixture.mjs';
const prefix='crow-pt3-item-',project=crypto.randomUUID(),armor=prefix+'medium-armor';
const smith=(name,owner,extra={})=>{
 const tool=crypto.randomUUID();
 return {name,owner,rations:3,traits:{mind:1,skills:'Blacksmithing',rules:{skills:['blacksmithing']},beltEntry1:tool,...extra.traits},items:[
  {id:tool,name:'Blacksmith’s Tools',quantity:1,gear:{width:1,stack:1,itemId:prefix+'blacksmith-s-tools',catalogue:'Blacksmith’s tools'}},...(extra.items??[])]};
};
const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[
 smith('Ada',0,{traits:{slotEntry2:project},items:[{id:project,name:'Unfinished: Medium Armor',quantity:1,gear:{width:3,stack:1,craft:{recipe:armor,points:6}}}]}),
 smith('Bram',1)],guestCount:2,clearWeather:true});
const activity=(p,name)=>p.getByRole('combobox',{name:'Занятие на отдыхе · '+name,exact:true});
const recipe=(p,name)=>p.getByRole('combobox',{name:'Рецепт · '+name,exact:true});
const blocker=p=>p.locator('[data-crow-craft-blocker]');
try{
 await gm.evaluate(()=>{Math.random=()=>.999});
 await tab(a,'hexcrawl');await tab(b,'hexcrawl');await tab(gm,'hexcrawl');
 await btn(a,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 for(const label of ['В дикой местности','В Миазме']){const checkbox=gm.getByRole('checkbox',{name:label,exact:true});if(await checkbox.isChecked()){await checkbox.and(gm.locator('input:enabled')).waitFor();await checkbox.click();await checkbox.and(gm.locator('input:not(:checked)')).waitFor();}}
 await activity(a,'Ada').and(a.locator('select:enabled')).waitFor();await activity(a,'Ada').selectOption('craft');
 await recipe(a,'Ada').and(a.locator('select:enabled')).waitFor();
 const resume=await recipe(a,'Ada').locator('option[value^="resume:"]:not([disabled])').first().getAttribute('value');
 assert.ok(resume);await recipe(a,'Ada').selectOption(resume);
 await gm.waitForFunction(k=>document.querySelector('select[aria-label="Рецепт · Ada"]')?.value===k,resume);
 await activity(b,'Bram').and(b.locator('select:enabled')).waitFor();await activity(b,'Bram').selectOption('craft');
 await recipe(b,'Bram').and(b.locator('select:enabled')).waitFor();
 const help=await recipe(b,'Bram').locator('option[value^="help:"]:not([disabled])').first().getAttribute('value');
 assert.ok(help);await recipe(b,'Bram').selectOption(help);
 await gm.waitForFunction(k=>document.querySelector('select[aria-label="Рецепт · Bram"]')?.value===k,help);
 // Actual owner inventory action invalidates both selected keys without
 // replacing them silently or exposing an unrelated inventory entry.
 await tab(a,'characters');await a.locator('[data-crow-hero-tab]').filter({hasText:'Ada'}).click();
 const unfinished=a.locator('[data-crow-place="pack:2"]');await unfinished.click();
 await btn(a,'Списать').click();await btn(a,'Подтвердить расход').click();await unfinished.and(a.locator('[data-crow-empty=true]')).waitFor();
 await tab(a,'hexcrawl');await blocker(a).waitFor();await blocker(b).waitFor();
 assert.equal(await blocker(a).innerText(),'Незавершённое изделие больше не в переносимых вещах');
 assert.equal(await blocker(b).innerText(),'Выбранный совместный проект больше недоступен');
 assert.equal(await recipe(a,'Ada').inputValue(),resume);assert.equal(await recipe(b,'Bram').inputValue(),help);
 assert.notEqual(await recipe(a,'Ada').locator('option[value="'+resume+'"]').getAttribute('disabled'),null);
 assert.notEqual(await recipe(b,'Bram').locator('option[value="'+help+'"]').getAttribute('disabled'),null);
 assert.doesNotMatch(await recipe(b,'Bram').locator('option[value="'+help+'"]').textContent(),/Ada|Средняя броня|Medium Armor/);
 const start=gm.getByRole('button',{name:'Подтвердить отдых',exact:true});await start.and(gm.locator('button:disabled')).waitFor();
 await a.reload();await tab(a,'hexcrawl');await blocker(a).waitFor();assert.equal(await blocker(a).innerText(),'Незавершённое изделие больше не в переносимых вещах');
 await activity(a,'Ada').and(a.locator('select:enabled')).waitFor();await activity(a,'Ada').selectOption('none');await recipe(a,'Ada').waitFor({state:'detached'});
 await activity(b,'Bram').and(b.locator('select:enabled')).waitFor();await activity(b,'Bram').selectOption('none');await recipe(b,'Bram').waitFor({state:'detached'});
 await gm.waitForFunction(()=>['Ada','Bram'].every(n=>document.querySelector('select[aria-label="Занятие на отдыхе · '+n+'"]')?.value==='none'));
 await start.and(gm.locator('button:enabled')).waitFor();await start.click();
 await a.locator('[data-crow-guest-rest-receipt]').waitFor();
 const result=await heroBundle(a,'Ada');assert.ok(!result.items.some(x=>x.gear?.craft||x.gear?.itemId===armor));
 assert.deepEqual(errors,[]);console.log('PASS actual stale resume and helper selection: own project spent, both precise disabled causes survive F5, GM blocked then normal rest, no craft award or foreign details');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText().catch(()=>'<closed>')).slice(-4000));console.error('ADA',(await a.locator('body').innerText().catch(()=>'<closed>')).slice(-3500));console.error('BRAM',(await b.locator('body').innerText().catch(()=>'<closed>')).slice(-3500));throw e;}finally{await close()}
