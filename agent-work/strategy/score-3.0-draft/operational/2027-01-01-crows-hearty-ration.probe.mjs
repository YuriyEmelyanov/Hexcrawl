import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle} from './crows-r4-fixture.mjs';
import {crowItemStarterKey} from '../../scripts/vtt-preview/crow-item-catalogue.mjs';
const hearty=crypto.randomUUID(),heartyId='crow-pt3-item-hearty-ration';
const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[
{name:'Ada',owner:0,rations:0,traits:{wound3:1,wound7:1,wound9:1,slotEntry1:hearty},items:[{id:hearty,name:'Hearty ration',quantity:1,gear:{width:1,stack:6,itemId:heartyId,catalogue:crowItemStarterKey(heartyId)}}]},
{name:'Bram',owner:1,rations:1,traits:{wound3:1,wound7:1,wound9:1}}],
guestCount:2,guestViewport:{width:1363,height:936}});
const shot=async(p,name)=>p.screenshot({path:'/tmp/hc-product-cycle17/'+name+'.png'});
const wounds=b=>Object.fromEntries(Object.entries(b.hero.crow).filter(([k,v])=>/^wound\d+$/.test(k)&&v));
try{
 const beforeA=await heroBundle(a,'Ada'),beforeB=await heroBundle(b,'Bram');
 assert.ok(beforeA.items.some(x=>x.gear?.itemId===heartyId&&x.quantity===1));assert.ok(beforeB.items.some(x=>x.gear?.itemId==='crow-pt3-item-ration'&&x.quantity===1));
 assert.equal(Object.keys(wounds(beforeA)).length,3);assert.equal(Object.keys(wounds(beforeB)).length,3);
 console.log('PRE',JSON.stringify({Ada:{items:beforeA.items,wounds:wounds(beforeA)},Bram:{items:beforeB.items,wounds:wounds(beforeB)}}));
 await tab(a,'hexcrawl');await tab(b,'hexcrawl');await gm.evaluate(()=>{Math.random=()=>.999});
 await btn(a,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();await a.getByText('Ваш дозор и запасы',{exact:true}).waitFor();await b.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
 await gm.locator('[data-camp-detail=recovery]').click();const person=(p,n)=>p.locator('[data-camp-person="'+n+'"]');
 const ga=await person(gm,'Ada').innerText(),gb=await person(gm,'Bram').innerText();
 console.log('GM_A',ga,'GM_B',gb);
 assert.match(ga,/Снять обычную рану/);assert.doesNotMatch(ga,/Вторая рана/);assert.match(gb,/Снять обычную рану/);
 await shot(gm,'gm-hearty-no-second-wound');
 assert.equal(await b.getByRole('combobox',{name:'Занятие на отдыхе · Ada',exact:true}).count(),0);
 await a.reload();await tab(a,'hexcrawl');await a.getByText('Ваш дозор и запасы',{exact:true}).waitFor();await shot(a,'guest-hearty-after-reload');
 await btn(gm,'Подтвердить отдых').click();await a.locator('[data-crow-guest-rest-receipt]').waitFor({timeout:18000});
 const ra=await a.locator('[data-crow-guest-rest-receipt]').innerText(),rb=await b.locator('[data-crow-guest-rest-receipt]').innerText();console.log('RECEIPTS',ra,rb);assert.match(ra,/Рационы 1/);assert.match(rb,/Рационы 1/);assert.doesNotMatch(ra,/Bram/);assert.doesNotMatch(rb,/Ada/);
 await shot(a,'guest-hearty-rest-receipt');
 const aa=await heroBundle(a,'Ada'),bb=await heroBundle(b,'Bram');console.log('POST',JSON.stringify({Ada:{items:aa.items,wounds:wounds(aa),stamina:aa.hero.crow.stamina},Bram:{items:bb.items,wounds:wounds(bb),stamina:bb.hero.crow.stamina}}));
 assert.equal(aa.hero.crow.stamina,7);assert.equal(bb.hero.crow.stamina,7);
 assert.equal(aa.items.filter(x=>x.gear?.itemId===heartyId).length,0);assert.equal(bb.items.filter(x=>x.gear?.itemId==='crow-pt3-item-ration').length,0);
 assert.equal(Object.keys(wounds(aa)).length,2,'reproduced defect: only one wound removed after Hearty ration');assert.equal(Object.keys(wounds(bb)).length,2,'normal control');
 await a.reload();const afterReload=await heroBundle(a,'Ada');assert.deepEqual(wounds(afterReload),wounds(aa));assert.equal(afterReload.items.filter(x=>x.gear?.itemId===heartyId).length,0);
 await shot(a,'guest-hearty-one-wound-only');
 assert.deepEqual(errors,[]);console.log('PASS REPRO: consumed confirmed Hearty ration, only one ordinary wound healed instead of two; normal ration control behaves correctly; private receipts, reload persistent, no browser errors.');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('A',(await a.locator('body').innerText()).slice(-3000));throw e;}finally{await close();}
