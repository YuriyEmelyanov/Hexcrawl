import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle,recordFrame} from './crows-r4-fixture.mjs';
const prefix='crow-pt3-item-',typed=prefix+'creature-part-demon';
const filler=Array.from({length:14},()=>crypto.randomUUID());
const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[
 {name:'Ada',owner:0,rations:4,traits:{mind:3,...Object.fromEntries([...Array.from({length:8},(_,i)=>'slotEntry'+(i+2)),...Array.from({length:4},(_,i)=>'beltEntry'+(i+1)),'handEntry1','handEntry2'].map((key,i)=>[key,filler[i]]))},items:filler.map(id=>({id,name:'Filler',quantity:1,gear:{width:1,stack:1}}))},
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
 await receipt(a).waitFor();const result=await receipt(a).innerText();console.log('RESULT',result);assert.match(result,/4 \+ 4 = 8/);assert.match(result,/5 в инвентаре/);assert.match(result,/3 передано в схрон/);
 const gmReceipt=gm.locator('[data-crow-rest-receipt] [data-crow-rest-activity=harvest]');
 await gmReceipt.waitFor();assert.match(await gmReceipt.innerText(),/Ada · Демон G/);assert.match(await gmReceipt.innerText(),/5 в инвентаре/);assert.match(await gmReceipt.innerText(),/3 передано в схрон здесь/);
 // The result is displayed without the previous-day history being expanded;
 // the second player's private receipt contains no other character outcome.
 assert.equal(await gm.getByRole('button',{name:'Итоги предыдущего дня',exact:true}).getAttribute('aria-pressed'),'false');
 await receipt(b).waitFor();assert.doesNotMatch(await receipt(b).innerText(),/Демон G|Ada|Часть демона/);
 const open=()=>receipt(a).getByRole('button',{name:'Открыть схрон',exact:true});
 const gmOpen=()=>gmReceipt.getByRole('button',{name:'Открыть схрон',exact:true});
 assert.equal(await receipt(b).getByRole('button',{name:'Открыть схрон',exact:true}).count(),0);
 await open().waitFor();await gmOpen().waitFor();await recordFrame(a,'harvest-receipt-direct-stash');
 await open().click();
 const ownStash=a.locator('[data-crow-stash-card]').filter({hasText:'Добыча: Демон G'});
 await ownStash.locator('[data-inventory-entry]').filter({hasText:'Часть демона'}).waitFor();
 const stashId=await ownStash.getAttribute('data-crow-stash-card');assert.ok(stashId);
 assert.equal(await a.locator('[data-crow-hero-tab]').filter({hasText:'Ada'}).getAttribute('aria-pressed'),'true');
 const moveParty=async(key)=>{
  await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=movement]').click();await gm.locator('[data-vtt-relocate]').click();await gm.locator('polygon.hex[data-hex-key="'+key+'"]').first().click();await gm.locator('[data-vtt-relocation-target="'+key+'"]').waitFor({state:'attached'});await gm.locator('[data-vtt-relocate-confirm]').click();await gm.locator('[data-vtt-party="'+key+'"]').waitFor({state:'attached'});
 };
 await moveParty('1,0');await ownStash.waitFor({state:'detached'});
 await tab(a,'hexcrawl');await a.locator('[data-hexcrawl-local-tab=camp]').click();await receipt(a).waitFor();assert.equal(await open().count(),0,'remote guest cannot open stale stash from receipt');
 await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=camp]').click();await gmOpen().waitFor();await gmOpen().click();
 const gmStash=gm.locator('[data-crow-stash-card="'+stashId+'"]');await gmStash.waitFor();assert.equal(await gmStash.getAttribute('data-stash-remote'),'true');await recordFrame(gm,'harvest-receipt-remote-gm');
 await moveParty('2,0');

 assert.equal(qty(await heroBundle(a,'Ada')),5);assert.equal(qty(await heroBundle(b,'Bram')),0);
 await a.reload();await tab(a,'hexcrawl');await a.locator('[data-hexcrawl-local-tab=camp]').click();await receipt(a).waitFor();assert.match(await receipt(a).innerText(),/4 \+ 4 = 8/);await open().waitFor();
 assert.equal(qty(await heroBundle(a,'Ada')),5);
 // Another guest may legally recover the shared overflow, not harvest again.
 await tab(b,'characters');await btn(b,'Bram').and(b.locator('[data-crow-hero-tab]')).click();await b.locator('[data-section=home]').click();
 const stash=b.locator('[data-crow-stash-card]').filter({hasText:'Добыча: Демон G'});await stash.waitFor();
 const part=stash.locator('[data-inventory-entry]').filter({hasText:'Часть демона'});await part.waitFor();assert.match(await part.innerText(),/3/);
 await part.click();await stash.getByRole('button',{name:'Переложить',exact:true}).click();
 await stash.locator('.crow-position-destination[data-crow-pack-focus="pack:2"]').click();await part.waitFor({state:'detached'});
 assert.equal(qty(await heroBundle(b,'Bram')),3);
 await tab(a,'hexcrawl');await a.locator('[data-hexcrawl-local-tab=camp]').click();await receipt(a).waitFor();await open().waitFor({state:'detached'});assert.equal(await open().count(),0,'empty overflow stash no longer offers the jump');
 await tab(gm,'battle');assert.equal(await monster.count(),0);
 assert.deepEqual(errors,[]);console.log('PASS hidden local Demon G approved by GM; two guests exclusive; reload; interrupted rest no parts; completed roll 4+4; 5 carried + 3 local stash; body destroyed');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText().catch(()=>'<closed>')).slice(-4000));console.error('ADA',(await a.locator('body').innerText().catch(()=>'<closed>')).slice(-3500));throw e;}finally{await close();}
