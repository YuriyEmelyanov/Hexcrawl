import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle,recordFrame} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.regions[0].pointOfInterestKinds['2,0']='cave';map.map.poiDiscovery={'poi:1:2,0':'passage'};map.map.crowsSettlements={starterGranted:true,byPoi:{},institutionSitesByPoi:{'poi:1:2,0':{prosperity:0,buildings:[{type:'smithy',level:1},{type:'shop',level:1},{type:'alchemyLab',level:2}]}}};
function spec(name,owner,gold){const purse=crypto.randomUUID(),demon=crypto.randomUUID(),animal=crypto.randomUUID();return {name,owner,rations:2,traits:{slotEntry2:purse,...(owner===0&&{slotEntry3:demon,slotEntry4:animal})},items:[{id:purse,name:'Coin purse',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-coin-purse',catalogue:'Coin purse',coinPurse:true}},{id:crypto.randomUUID(),name:'gc',quantity:gold,containedIn:purse},...(owner===0?[{id:demon,name:'Demon Part',quantity:3,gear:{width:1,stack:5,itemId:'crow-pt3-item-creature-part-demon'}},{id:animal,name:'Animal Part',quantity:2,gear:{width:1,stack:5,itemId:'crow-pt3-item-creature-part-animal'}}]:[])]};}
const {gm,guests:[a,b],relay,errors,close}=await freshR4({map,heroSpecs:[spec('Ada',0,50),spec('Bora',1,5)]});
const point=p=>p.locator('[data-vtt-note-id]').first(),service=p=>p.locator('#point-services'),smith=p=>service(p).locator('details[data-institution=smithy]'),shop=p=>service(p).locator('details[data-institution=shop]'),alchemy=p=>service(p).locator('details[data-institution=alchemyLab]');
const balance=bundle=>bundle.items.filter(x=>x.name==='gc').reduce((n,x)=>n+x.quantity,0);
const row=(p,id)=>smith(p).locator(`[data-merchandise-id="crow-pt3-item-${id}"]`);
const visit=()=>gm.getByRole('button',{name:/^Войти ·/});
let stage='before';try{
 await a.setViewportSize({width:1363,height:936});
 for(const p of [a,b]){await point(p).click();assert.equal(await service(p).isVisible(),false);}
 await visit().click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 for(const p of [a,b]){
  await service(p).waitFor();
  assert.deepEqual(await service(p).locator('details[data-institution]').evaluateAll(xs=>xs.map(x=>[x.dataset.institution,x.open])),[['smithy',false],['shop',false],['alchemyLab',false]],`all institutions initially collapsed at ${p.viewportSize().width}px`);
  assert.equal(await row(p,'sword').isVisible(),false,'smithy items hidden until explicit click');
  await smith(p).locator('summary').click();assert.equal(await row(p,'sword').isVisible(),true);
 }
 assert.equal(await gm.locator('#point-services').count(),0,'guest commerce controls not mounted in GM editor');
 stage='filtered stock and own gold';assert.match(await service(a).locator('[data-commerce-gold]').innerText(),/50/);assert.match(await service(b).locator('[data-commerce-gold]').innerText(),/5/);
 assert.equal(await smith(a).locator('[data-merchandise-id="crow-pt3-item-bear-trap"]').count(),0);
 await alchemy(a).locator('summary').click();assert.equal(await alchemy(a).locator('[data-merchandise-id="crow-pt3-item-strong-poison"]').count(),1);assert.equal(await alchemy(a).locator('[data-merchandise-id="crow-pt3-item-greater-healing-potion"]').count(),0);
 assert.equal(await row(b,'sword').getByRole('button',{name:'Купить'}).isDisabled(),true);
 stage='purchase';await row(a,'sword').getByRole('button',{name:'Купить'}).click();await service(a).locator('[data-commerce-gold]').filter({hasText:'38'}).waitFor();
 assert.equal(await smith(a).evaluate(x=>x.open),true,'purchase refresh preserves explicit smithy opening');assert.equal(await shop(a).evaluate(x=>x.open),false,'purchase refresh does not open other merchants');
 const buy=relay.commands.filter(c=>c.kind==='crow-institution-purchase');assert.equal(buy.filter(c=>c.status===200).length,1);
 await recordFrame(a,'commerce-v39-smithy');
 stage='sale only correct merchant';await shop(a).locator('summary').click();assert.equal(await shop(a).locator('[data-sale-entry]').filter({hasText:'Меч'}).count(),0);
 const sell=smith(a).locator('[data-sale-entry]').filter({hasText:'Меч'});await sell.getByRole('button',{name:'Продать'}).click();await service(a).locator('[data-commerce-gold]').filter({hasText:'44'}).waitFor();
 assert.equal(await smith(a).locator('[data-sale-entry]').filter({hasText:'Меч'}).count(),0);assert.match(await service(b).locator('[data-commerce-gold]').innerText(),/5/);
 stage='other owner purchase';await shop(b).locator('summary').click();const rope=shop(b).locator('[data-merchandise-id="crow-pt3-item-rope"]');await rope.getByRole('button',{name:'Купить'}).click();await service(b).locator('[data-commerce-gold]').filter({hasText:'3'}).waitFor();
 stage='last coins and reload';const candle=shop(b).locator('[data-merchandise-id="crow-pt3-item-candle"]');await candle.getByRole('spinbutton').fill('3');await candle.getByRole('button',{name:'Купить'}).click();await service(b).locator('[data-commerce-gold]').filter({hasText:'0 зм'}).waitFor();
 await b.reload();await tab(b,'characters');await b.getByRole('button',{name:'Bora',exact:true}).click();const zeroPurse=b.locator('.crow-position-card').filter({hasText:/0 \/ 500/}).first();await zeroPurse.waitFor();const purseEntry=await zeroPurse.getAttribute('data-inventory-entry');
 const empty=await heroBundle(b,'Bora');assert.equal(balance(empty),0);assert.equal(empty.items.find(x=>x.gear?.itemId==='crow-pt3-item-rope')?.quantity,1);
 stage='sale credits same empty purse after F5';await tab(b,'hexcrawl');await point(b).click();await service(b).waitFor();if(!await shop(b).evaluate(e=>e.open))await shop(b).locator('summary').click();await shop(b).locator('[data-sale-entry]').filter({hasText:'Верёвка'}).getByRole('button',{name:'Продать'}).click();await service(b).locator('[data-commerce-gold]').filter({hasText:'1 зм'}).waitFor();
 const bundleB=await heroBundle(b,'Bora');assert.equal(balance(bundleB),1);assert.equal(bundleB.items.find(x=>x.name==='gc').containedIn,bundleB.items.find(x=>x.gear?.coinPurse).id);await b.locator(`[data-inventory-entry="${purseEntry}"]`).filter({hasText:/1 \/ 500/}).waitFor();assert.ok(!bundleB.items.some(x=>x.gear?.itemId==='crow-pt3-item-rope'&&x.quantity>0));
 stage='typed material sale through real alchemist';await tab(a,'hexcrawl');await point(a).click();await service(a).waitFor();if(!await alchemy(a).evaluate(e=>e.open))await alchemy(a).locator('summary').click();
 const daemonSale=alchemy(a).locator('[data-sale-entry]').filter({hasText:'Часть демона'});await daemonSale.waitFor();
 assert.equal(await alchemy(a).locator('[data-sale-entry]').filter({hasText:'Часть животного'}).count(),0);
 assert.equal(await alchemy(a).locator('[data-merchandise-id^="crow-pt3-item-creature-part"]').count(),0);
 await daemonSale.getByRole('spinbutton').fill('3');await daemonSale.getByRole('button',{name:'Продать'}).click();await service(a).locator('[data-commerce-gold]').filter({hasText:'74'}).waitFor();
 const bundleA=await heroBundle(a,'Ada');assert.equal(balance(bundleA),74);
 assert.equal(bundleA.items.filter(r=>r.gear?.itemId==='crow-pt3-item-creature-part-demon').reduce((n,r)=>n+r.quantity,0),0);
 assert.equal(bundleA.items.find(r=>r.gear?.itemId==='crow-pt3-item-creature-part-animal').quantity,2);assert.ok(!bundleA.items.some(r=>r.gear?.itemId==='crow-pt3-item-sword'&&r.quantity>0));assert.deepEqual(errors,[]);
 console.log('PASS real two guest owners: explicit institution entry; hidden earlier; exact level stock; funds denied; 50→38→44 sword sale valid only smithy; 44→74 sale of 3 demon parts at alchemist, animal parts not eligible; 5→3→0→1 other owner, same nested purse after F5, exact portable balance; no JS errors');
}catch(e){console.error('BLOCKED',stage,e.message,JSON.stringify(relay.commands).slice(-2000));console.error('A', (await a.locator('body').innerText()).slice(0,2500));throw e;}finally{await close();}
