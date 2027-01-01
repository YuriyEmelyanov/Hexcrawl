import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle} from './crows-r4-fixture.mjs';
const prefix='crow-pt3-item-',typed=prefix+'creature-part-demon';
const tool=crypto.randomUUID();
const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[
 {name:'Ada',owner:0,rations:4,traits:{mind:3,skills:'Alchemy',rules:{skills:['alchemy']},beltEntry1:tool},items:[{id:tool,name:'Alchemist’s Tools',quantity:1,gear:{width:1,stack:1,itemId:prefix+'alchemist-s-tools',catalogue:'Alchemist’s tools'}}]},
 {name:'Bram',owner:1,rations:4}],guestCount:2,guestViewport:{width:390,height:844},clearWeather:true});
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const activity=(p,name)=>p.getByRole('combobox',{name:'Занятие на отдыхе · '+name,exact:true});
const choice=(p,name)=>p.getByRole('combobox',{name:'Разделка · '+name,exact:true});
const receipt=p=>p.locator('[data-crow-guest-rest-receipt]');
const qty=bundle=>bundle.items.filter(x=>x.gear?.itemId===typed).reduce((s,x)=>s+x.quantity,0);
async function waitDraft(){
 await gm.locator('[data-crow-rest-plan-summary]').waitFor();await a.getByText('Ваш дозор и запасы',{exact:true}).waitFor();await b.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
}
async function setCheck(label,value){const checkbox=gm.getByRole('checkbox',{name:label,exact:true});if(await checkbox.isChecked()!==value){await checkbox.and(gm.locator('input:enabled')).waitFor();await checkbox.click();await checkbox.and(gm.locator(value?'input:checked':'input:not(:checked)')).waitFor();}}
// Every d6 is exactly 4. A sequential global RNG fixture is vulnerable to unrelated asynchronous UI/network calls consuming the intended faces.
async function setHarvestDice(){await gm.evaluate(()=>{Math.random=()=>.5;});}
try{
 await tab(gm,'battle');await battle(gm).locator('[data-battle-new-scene]').click();await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('12');await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('8');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();await field(gm).waitFor();
 const board=await field(gm).boundingBox();await battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true}).click();
 await gm.locator('#vtt-panel-reference .battle-scene-panel input[type=search]').fill('Демон G');
 const demon=gm.locator('#vtt-panel-reference .battle-scene-panel button[data-battle-catalog-pick]').filter({hasText:'Демон G'}).first();await demon.waitFor();
 await demon.dragTo(field(gm),{targetPosition:{x:Math.round(board.width*.65),y:Math.round(board.height*.5)}});
 const monster=field(gm).getByRole('button',{name:'Демон G',exact:true});await monster.waitFor();await tab(gm,'battle');
 await monster.click();const editButton=gm.locator('.battle-field-quick button[data-battle-edit-value=stamina]');await editButton.waitFor();
 await editButton.click();const edit=gm.locator('.battle-field-quick input[data-battle-edit-value=stamina]');await edit.fill('0');await edit.press('Enter');
 await gm.waitForFunction(()=>document.querySelector('.battle-field-quick button[data-battle-edit-value=stamina]')?.textContent.trim()==='0');
 await tab(a,'battle');await field(a).waitFor({state:'hidden'});await tab(b,'battle');await field(b).waitFor({state:'hidden'});
 await tab(gm,'hexcrawl');await tab(a,'hexcrawl');await tab(b,'hexcrawl');
 await gm.evaluate(()=>{Math.random=()=>.999});await btn(a,'Разбить лагерь').click();await waitDraft();
 await activity(a,'Ada').and(a.locator('select:enabled')).waitFor();await activity(a,'Ada').selectOption('harvest');
 await activity(b,'Bram').and(b.locator('select:enabled')).waitFor();await activity(b,'Bram').selectOption('harvest');
 await choice(a,'Ada').waitFor();await choice(b,'Bram').waitFor();
 assert.equal(await choice(a,'Ada').locator('option').count(),1);assert.equal(await choice(b,'Bram').locator('option').count(),1);
 assert.equal(await a.locator('[data-crow-harvest-bodies]').count(),0);
 await gm.waitForFunction(()=>['Ada','Bram'].every(n=>document.querySelector('[aria-label="Занятие на отдыхе · '+n+'"]')?.value==='harvest'));
 await gm.locator('[data-crow-harvest-body]').getByRole('button',{name:'Открыть для разделки',exact:true}).click();
 await a.waitForFunction(()=>document.querySelector('select[aria-label="Разделка · Ada"]')?.options.length===2);
 await b.waitForFunction(()=>document.querySelector('select[aria-label="Разделка · Bram"]')?.options.length===2);
 const key=await choice(a,'Ada').locator('option').nth(1).getAttribute('value');
 await choice(a,'Ada').selectOption(key);
 await b.waitForFunction(()=>document.querySelector('select[aria-label="Разделка · Bram"]')?.options.length===1);
 await activity(b,'Bram').selectOption('none');await choice(b,'Bram').waitFor({state:'detached'});
 await a.reload();await tab(a,'hexcrawl');await choice(a,'Ada').waitFor();assert.equal(await choice(a,'Ada').inputValue(),key);
 await gm.locator('[data-camp-detail=recovery]').click();await gm.waitForFunction(k=>document.querySelector('select[aria-label="Разделка · Ada"]')?.value===k,key);
 assert.equal(qty(await heroBundle(a,'Ada')),0);
 // Interrupted outdoor rest: no physical parts or body consumption.
 await setCheck('В Миазме',false);await setCheck('В дикой местности',true);
 await gm.evaluate(()=>{Math.random=()=>0});await btn(gm,'Подтвердить отдых').click();
 await gm.locator('[data-crow-camp-event]').waitFor();await btn(gm,'Прервать отдых').click();
 await gm.locator('[data-crow-camp-event]').waitFor({state:'detached'});
 assert.equal(qty(await heroBundle(a,'Ada')),0);
 await gm.evaluate(()=>{Math.random=()=>.999});await tab(a,'hexcrawl');await btn(a,'Разбить лагерь').click();await waitDraft();
 await setCheck('В Миазме',false);await setCheck('В дикой местности',false);
 await choice(a,'Ada').waitFor();assert.equal(await choice(a,'Ada').inputValue(),key);
 await gm.locator('[data-camp-detail=recovery]').click();await gm.waitForFunction(k=>document.querySelector('select[aria-label="Разделка · Ada"]')?.value===k,key);
 await setHarvestDice();await btn(gm,'Подтвердить отдых').click();
 await receipt(a).waitFor();const result=await receipt(a).innerText();console.log('RESULT',result);assert.match(result,/4 \+ 4 = 8/);assert.match(result,/8 в инвентаре/);
 assert.equal(qty(await heroBundle(a,'Ada')),8);assert.equal(qty(await heroBundle(b,'Bram')),0);
 await a.reload();await tab(a,'hexcrawl');await a.locator('[data-hexcrawl-local-tab=camp]').click();await receipt(a).waitFor();assert.match(await receipt(a).innerText(),/4 \+ 4 = 8/);
 assert.equal(qty(await heroBundle(a,'Ada')),8);
 // Both guests re-enter after recovery; only Ada possesses materials and tool.
 await gm.evaluate(()=>{Math.random=()=>.999});await tab(a,'hexcrawl');await tab(b,'hexcrawl');await tab(gm,'hexcrawl');
 await btn(a,'Разбить лагерь').click();await waitDraft();await setCheck('В Миазме',false);await setCheck('В дикой местности',false);
 await activity(a,'Ada').and(a.locator('select:enabled')).waitFor();await activity(a,'Ada').selectOption('craft');
 const recipe=a.getByRole('combobox',{name:'Рецепт · Ada',exact:true});await recipe.and(a.locator('select:enabled')).waitFor();
 await recipe.selectOption('new:'+prefix+'oil-flask');await gm.waitForFunction(()=>document.querySelector('[aria-label="Рецепт · Ada"]')?.value==='new:crow-pt3-item-oil-flask');
 assert.equal(await b.getByRole('combobox',{name:'Рецепт · Ada',exact:true}).count(),0);
 const attest=btn(gm,'Прошло три ДТ');if(await attest.isVisible()){await attest.click();await attest.waitFor({state:'hidden'});}
 const start=gm.getByRole('button',{name:/^(Подтвердить отдых|Подтвердить · 6 ч \/ 3 DT прошло)$/});await start.and(gm.locator('button:enabled')).waitFor();await start.click();
 const pane=a.locator('[data-crow-crafting-panel]');await pane.waitFor();await gm.evaluate(()=>{Math.random=()=>.45});await pane.locator('[data-crow-craft-roll]').click();
 await pane.locator('[data-crow-craft-result]').waitFor();await a.reload();await tab(a,'hexcrawl');await pane.locator('[data-crow-craft-result]').waitFor();
 assert.equal(await pane.locator('[data-crow-craft-roll]').count(),0);await btn(pane,'Принять').click();await receipt(a).waitFor();
 const completed=await heroBundle(a,'Ada');assert.equal(qty(completed),7);assert.equal(completed.items.filter(x=>x.gear?.itemId===prefix+'oil-flask').reduce((n,x)=>n+x.quantity,0),4);
 assert.equal(completed.hero.crow.xp??0,0);assert.equal((await heroBundle(b,'Bram')).hero.crow.xp??0,0);
 await tab(gm,'battle');assert.equal(await monster.count(),0);
 assert.deepEqual(errors,[]);console.log('PASS GM + two guests: hidden Demon G, interruption no award, exactly 8 parts, reload, craft 4 oil flasks from 1 part, 7 retained, XP unchanged, body absent');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText().catch(()=>'<closed>')).slice(-4000));console.error('ADA',(await a.locator('body').innerText().catch(()=>'<closed>')).slice(-3500));throw e;}finally{await close();}
