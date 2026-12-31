import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle} from './crows-r4-fixture.mjs';
const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[
 {name:'Ada',owner:0,rations:2},{name:'Bram',owner:1,rations:2},
 {name:'Cleo',owner:0,rations:2,traits:{wound1:1,wound2:1}}
],guestCount:2,clearWeather:true});
const activity=(page,name)=>page.getByRole('combobox',{name:'Занятие на отдыхе · '+name,exact:true});
const target=(page,name)=>page.getByRole('combobox',{name:'Уход за ранами · '+name,exact:true});
const status=p=>p.locator('[data-party-panel-status]');
try{
 await gm.evaluate(()=>{Math.random=()=>.999});
 await btn(a,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 await a.getByText('Ваш дозор и запасы',{exact:true}).waitFor();await b.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
 await gm.locator('[data-camp-detail=recovery]').click();
 await activity(a,'Ada').selectOption('tend');await target(a,'Ada').selectOption({label:'Cleo'});
 await gm.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>s.getAttribute('aria-label')==='Уход за ранами · Ada'&&s.value));
 await gm.getByRole('combobox',{name:'Пища · Ada',exact:true}).selectOption('none');
 await gm.getByText(/Не хватает еды: Ada/).waitFor();await a.getByText('Ada · нет еды',{exact:true}).waitFor();
 await activity(b,'Bram').selectOption('tend');
 await target(b,'Bram').waitFor();await gm.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>s.getAttribute('aria-label')==='Занятие на отдыхе · Bram'&&s.value==='tend'));
 const confirm=btn(gm,'Подтвердить отдых');await confirm.and(gm.locator('button:enabled')).waitFor();
 assert.equal(await status(b).getByRole('button',{name:'Уход · Bram',exact:true}).count(),0,'no selectable wounded ally, no blocking action');
 assert.equal(await target(a,'Ada').inputValue(),await target(a,'Ada').locator('option').filter({hasText:'Cleo'}).getAttribute('value'),'reservation remains explicit');
 // Deliberately clear the first actor, opening the same target to Bram.
 await activity(a,'Ada').and(a.locator('select:enabled')).waitFor();await activity(a,'Ada').selectOption('none');
 await gm.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>s.getAttribute('aria-label')==='Занятие на отдыхе · Ada'&&s.value==='none'));
 await status(b).getByRole('button',{name:'Уход · Bram',exact:true}).waitFor();
 await status(gm).getByText(/Bram · Выберите союзника для ухода/).waitFor();
 assert.equal(await confirm.isEnabled(),false);assert.equal(await status(a).getByRole('button',{name:'Уход · Bram',exact:true}).count(),0);
 await target(b,'Bram').selectOption({label:'Cleo'});await confirm.and(gm.locator('button:enabled')).waitFor();
 await confirm.click();await a.locator('[data-crow-guest-rest-receipt]').waitFor();
 const receipt=b.locator('[data-crow-guest-rest-receipt]');await receipt.waitFor();assert.match(await receipt.innerText(),/Уход за ранами союзника.*выполнено/);
 const cleo=await heroBundle(a,'Cleo');assert.equal(cleo.hero.crow.wound1,0);assert.equal(cleo.hero.crow.wound2,0);
 const rations=h=>h.items.filter(x=>x.gear?.itemId==='crow-pt3-item-ration').reduce((n,x)=>n+x.quantity,0);
 assert.equal(rations(cleo),1,'exactly one ration paid');
 await a.reload();await tab(a,'characters');await a.getByRole('button',{name:'Cleo',exact:true}).waitFor();
 const after=await heroBundle(a,'Cleo');assert.equal(after.hero.crow.wound1,0);assert.equal(after.hero.crow.wound2,0);assert.equal(rations(after),1,'no repeat after reload');assert.deepEqual(errors,[]);
 console.log('PASS unavailable reserved tending target never blocks camp; clear reservation, own action, one successful two-wound recovery, independent players.');
} catch(e){console.error("COMMANDS",JSON.stringify(relay.commands.slice(-15)));console.error("GM",(await gm.locator("body").innerText()).slice(-2500));console.error("A",(await a.locator("body").innerText()).slice(-2000));console.error("B",(await b.locator("body").innerText()).slice(-2000));throw e} finally {await close()}
