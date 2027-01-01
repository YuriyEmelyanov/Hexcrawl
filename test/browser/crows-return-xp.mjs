import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';import {regionFixture} from '../helpers/region-fixture.mjs';import {clickVttNeighbor} from './vtt-movement.mjs';import {dayBtn} from './crows-day-ui.mjs';
const map=regionFixture();map.map.poiDiscovery={'poi:1:2,0':'passage'};map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'shop',level:1}]}},institutionSitesByPoi:{}};map.map.roads=[{id:1,regionId:1,segments:[{from:{q:2,r:0},to:{q:1,r:0},kind:'road'}]}];map.map.rivers=[];map.map.crossings=[];map.counters.nextRoadId=2;map.map.biomeOverrideByHexKey={};
const {gm,guests:[a,b],errors,close,relay}=await freshR4({map,clearWeather:true,heroSpecs:[{name:'Ada',owner:0,rations:1},{name:'Bora',owner:1,rations:1},{name:'Cora',owner:0,rations:1}]});
async function move(dir,dest){await gm.evaluate(()=>{Math.random=()=>.999;});await tab(gm,'hexcrawl');await clickVttNeighbor(gm,dir);await gm.locator('[data-vtt-confirm]:visible').click();await gm.locator(`[data-vtt-party="${dest}"]`).waitFor();for(const p of [a,b]){await tab(p,'hexcrawl');await p.waitForFunction(k=>(document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')??document.querySelector('#position')?.value)===k,dest);}}
async function xp(){const A=await heroBundle(a,'Ada'),B=await heroBundle(b,'Bora'),C=await heroBundle(a,'Cora');return {xp:[A.hero.crow.xp,B.hero.crow.xp,C.hero.crow.xp],rested:[A.hero.crow.restedXP,B.hero.crow.restedXP,C.hero.crow.restedXP],finds:A.items.filter(x=>x.treasureFind).map(x=>({value:x.treasureFind.value,id:x.treasureFind.id,name:x.name})),Bfinds:B.items.filter(x=>x.treasureFind).length};}
async function addKnife(p,hero){
 await tab(p,'characters');await p.getByRole('button',{name:hero,exact:true}).click();
 const form=p.locator('#assigned-hero-form');await form.locator('[data-section=sheet]').click();
 const pack=form.locator('.crow-position-pack'),slot=pack.locator('[data-crow-place="pack:2"]');await slot.click();
 const editor=pack.locator('[data-inventory-action=inventory-add]');await editor.getByRole('textbox',{name:'Название'}).fill('Knife');
 await editor.getByRole('button',{name:'Нож',exact:true}).click();await editor.getByRole('button',{name:'Добавить вещь'}).click();
 await slot.filter({hasText:'Нож'}).waitFor();
}
const formula=p=>p.locator('[data-crow-return-xp-formula]');
const receiptText='Добыча: 10,01 зм ÷ 2 игрока = 5 XP каждому (округлено вниз)';
async function receipt(p){await tab(p,'chat');const row=p.locator('[data-chat-kind=system]').filter({hasText:receiptText});await row.waitFor();assert.equal(await row.count(),1);assert.equal(await p.locator('[data-chat-kind=system]').filter({hasText:/Добыча: .* XP каждому/}).count(),1);assert.doesNotMatch(await row.innerText(),/Ada|Bora|Cora|Iron|Knife|Нож/)}
async function awaitGmKnife(hero){await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:hero}).click();const sheet=gm.locator('[data-section=sheet]:visible');if(await sheet.count())await sheet.first().click();await gm.locator('.crow-position-pack [data-crow-place="pack:2"]').filter({hasText:'Нож'}).waitFor();await tab(gm,'hexcrawl');}
let stage='start';try{
 const panelXp=gm.locator('[data-crow-return-xp]');const initial=await xp();assert.deepEqual(initial.xp,[0,0,0]);await tab(gm,'hexcrawl');await gm.getByRole('button',{name:/^Выйти ·/}).click();
 stage='travel outside';await move(3,'1,0');
 stage='actual guest manual additions outdoors';await addKnife(a,'Ada');await addKnife(a,'Cora');await awaitGmKnife('Cora');
 stage='award';await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();const panel=gm.locator('[data-crow-treasure-panel]');await panel.getByRole('combobox',{name:'Получатель добычи',exact:true}).selectOption({label:'Ada'});await gm.evaluate(()=>{window.__oldRandom??=Math.random;Math.random=()=>.335;});await panel.locator('[data-crow-treasure-roll=minor]').click();await panel.locator('[data-crow-treasure-packed]').filter({hasText:'Ada'}).waitFor();await gm.evaluate(()=>{Math.random=window.__oldRandom;});
 const outside=await xp();assert.deepEqual(outside.xp,[0,0,0]);assert.equal(outside.finds.length,1);assert.equal(outside.finds[0].value,10);assert.equal(await panelXp.count(),0);
 stage='return';await move(0,'2,0');const enter=gm.getByRole('button',{name:/^Войти ·/});if(await enter.isVisible())await enter.click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 await panelXp.waitFor();assert.equal(await formula(gm).innerText(),'10 зм ÷ 2 игрока = 5 XP каждому');
 assert.equal(await panelXp.locator('.crow-return-xp-rows').count(),0,'formula is visible before expanding details');
 assert.equal(await a.locator('[data-crow-return-xp]').count(),0);assert.equal(await b.locator('[data-crow-return-xp]').count(),0);
 const awardButton=panelXp.locator('[data-crow-return-xp-confirm]'),findsButton=panelXp.getByRole('button',{name:/^Добыча/});
 await panelXp.locator('[data-crow-return-xp-unresolved]').filter({hasText:'уточнить 2'}).waitFor();
 assert.equal(await awardButton.isDisabled(),true,'unknown finds cannot be implicitly excluded while closed');
 await findsButton.click();let reviews=panelXp.locator('[data-crow-return-xp-review]');
 await reviews.nth(1).waitFor();assert.equal(await reviews.count(),2);
 assert.equal(await awardButton.isDisabled(),true,'expansion alone must never authorize the existing default exclusion');
 for(const row of await reviews.all()){assert.equal(await row.locator('[data-crow-return-xp-include]').getAttribute('aria-pressed'),'false');assert.equal(await row.locator('[data-crow-return-xp-exclude]').getAttribute('aria-pressed'),'false');}
 const check=panelXp.locator('.crow-return-xp-row input[type=checkbox]');await check.uncheck();
 assert.equal(await formula(gm).innerText(),'0 зм ÷ 2 игрока = 0 XP каждому');await check.check();
 stage='unreviewed origin survives refresh and re-entry';
 await gm.reload();await tab(gm,'hexcrawl');await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 await Promise.all([a.reload(),b.reload()]);await tab(a,'characters');await tab(b,'characters');
 await gm.getByRole('button',{name:/^Выйти ·/}).click();await gm.getByRole('button',{name:/^Войти ·/}).click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 await panelXp.locator('[data-crow-return-xp-unresolved]').filter({hasText:'уточнить 2'}).waitFor();assert.equal(await awardButton.isDisabled(),true);
 await findsButton.click();reviews=panelXp.locator('[data-crow-return-xp-review]');await reviews.nth(1).waitFor();
 const adaReview=reviews.filter({has:gm.locator('[data-crow-return-xp-holder]').filter({hasText:'Сейчас: Ada ×1'})}),coraReview=reviews.filter({has:gm.locator('[data-crow-return-xp-holder]').filter({hasText:'Сейчас: Cora ×1'})});
 assert.equal(await adaReview.count(),1);assert.equal(await coraReview.count(),1);
 await adaReview.locator('[data-crow-return-xp-include]').click();
 await adaReview.locator('input[type=number]').fill('0.01');
 await panelXp.locator('[data-crow-return-xp-unresolved]').filter({hasText:'уточнить 1'}).waitFor();
 assert.equal(await awardButton.isDisabled(),true,'one reviewed find is not enough');
 await coraReview.locator('[data-crow-return-xp-exclude]').click();
 await panelXp.locator('[data-crow-return-xp-unresolved]').waitFor({state:'detached'});
 assert.equal(await awardButton.isEnabled(),true);
 assert.equal(await formula(gm).innerText(),'10,01 зм ÷ 2 игрока = 5 XP каждому (округлено вниз)');
 if(process.env.RETURN_XP_EVIDENCE)await gm.screenshot({path:process.env.RETURN_XP_EVIDENCE+'-review.png'});
 await findsButton.click();
 await gm.setViewportSize({width:320,height:568});const collapsed=gm.locator('.side-panel-toggle[aria-expanded=false]');if(await collapsed.isVisible())await collapsed.click();await formula(gm).waitFor();assert.ok(await formula(gm).evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1;}),'mobile formula fits');
 if(process.env.RETURN_XP_EVIDENCE)await gm.screenshot({path:process.env.RETURN_XP_EVIDENCE+'-mobile.png'});
 await gm.setViewportSize({width:1363,height:936});if(process.env.RETURN_XP_EVIDENCE)await gm.screenshot({path:process.env.RETURN_XP_EVIDENCE+'-gm.png'});
 const returned=await xp();assert.deepEqual(returned.finds,outside.finds);assert.deepEqual(returned.xp,[0,0,0]);
 stage='explicit decisions commit once';await awardButton.click();await panelXp.waitFor({state:'detached'});await a.locator('[data-crow-edit-field=xp]').filter({hasText:'5'}).waitFor();await b.locator('[data-crow-edit-field=xp]').filter({hasText:'5'}).waitFor();const final=await xp();assert.deepEqual(final.xp,[5,5,5]);assert.deepEqual(final.rested,[0,0,0]);assert.deepEqual(final.finds,returned.finds);assert.ok((await heroBundle(a,'Ada')).items.some(x=>x.gear?.itemId==='crow-pt3-item-knife'));assert.ok((await heroBundle(a,'Cora')).items.some(x=>x.gear?.itemId==='crow-pt3-item-knife'));await receipt(gm);await receipt(a);await receipt(b);
 stage='reload and re-entry';await gm.reload();await tab(gm,'hexcrawl');await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 await Promise.all([a.reload(),b.reload()]);await tab(a,'characters');await tab(b,'characters');
 assert.equal(await panelXp.count(),0);await gm.getByRole('button',{name:/^Выйти ·/}).click();await gm.getByRole('button',{name:/^Войти ·/}).click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();assert.equal(await panelXp.count(),0);const reloaded=await xp();assert.deepEqual(reloaded.xp,[5,5,5]);
 stage='zero award settlement';await tab(gm,'hexcrawl');await gm.getByRole('button',{name:/^Выйти ·/}).click();await move(3,'1,0');
 await dayBtn(gm,'Встречи').click();await panel.getByRole('combobox',{name:'Получатель добычи',exact:true}).selectOption({label:'Cora'});
 await gm.evaluate(()=>{window.__oldRandom??=Math.random;Math.random=()=>.335;});
 await panel.locator('[data-crow-treasure-roll=minor]').click();await panel.locator('[data-crow-treasure-packed]').filter({hasText:'Cora'}).waitFor();
 await gm.evaluate(()=>{Math.random=window.__oldRandom;});
 await move(0,'2,0');if(await enter.isVisible())await enter.click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 await panelXp.waitFor();assert.equal(await formula(gm).innerText(),'10 зм ÷ 2 игрока = 5 XP каждому');assert.equal(await awardButton.isEnabled(),true,'known-only finds need no extra review');assert.equal(await panelXp.locator('[data-crow-return-xp-unresolved]').count(),0);await findsButton.click();
 await panelXp.locator('.crow-return-xp-row input[type=number]').fill('0.01');
 assert.equal(await formula(gm).innerText(),'0,01 зм ÷ 2 игрока = 0 XP каждому (округлено вниз)');
 await findsButton.click();await awardButton.click();await panelXp.waitFor({state:'detached'});
 assert.deepEqual((await xp()).xp,[5,5,5]);
 await tab(gm,'hexcrawl');await gm.getByRole('button',{name:/^Выйти ·/}).click();await gm.getByRole('button',{name:/^Войти ·/}).click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();assert.equal(await panelXp.count(),0);
 stage='zero-only unverified find explicitly excluded';await gm.getByRole('button',{name:/^Выйти ·/}).click();await move(3,'1,0');await addKnife(b,'Bora');await awaitGmKnife('Bora');
 await move(0,'2,0');if(await enter.isVisible())await enter.click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();await panelXp.waitFor();
 assert.equal(await formula(gm).innerText(),'0 зм ÷ 2 игрока = 0 XP каждому');assert.equal(await awardButton.isDisabled(),true);
 await findsButton.click();await panelXp.locator('[data-crow-return-xp-review] [data-crow-return-xp-exclude]').click();assert.equal(await awardButton.isEnabled(),true);await awardButton.click();await panelXp.waitFor({state:'detached'});
 assert.deepEqual((await xp()).xp,[5,5,5]);assert.ok((await heroBundle(b,'Bora')).items.some(x=>x.gear?.itemId==='crow-pt3-item-knife'));
 await tab(gm,'hexcrawl');await gm.getByRole('button',{name:/^Выйти ·/}).click();await gm.getByRole('button',{name:/^Войти ·/}).click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();assert.equal(await panelXp.count(),0);
 await receipt(gm);await receipt(a);await receipt(b);assert.deepEqual(errors,[]);
 console.log('PASS actual road treasure to home, 3 heroes / 2 players, compact formula, exact decimal floor and 0, explicit include/exclude and pending preserved after F5, known-only needs no review, same public receipt once per audience, XP unchanged on zero and repeat, private panel absent.');
}catch(e){console.error('BLOCKED',stage,e.message,JSON.stringify(relay.commands.slice(-15)));console.error((await gm.locator('body').innerText()).slice(0,3500));console.error((await a.locator('body').innerText()).slice(0,1500));process.exitCode=1;}
finally{await close();}
