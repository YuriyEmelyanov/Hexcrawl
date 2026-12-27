import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle,recordFrame} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.regions[0].pointOfInterestKinds['2,0']='cave';map.map.poiDiscovery={'poi:1:2,0':'passage'};map.map.crowsSettlements={starterGranted:true,byPoi:{},institutionSitesByPoi:{'poi:1:2,0':{prosperity:0,buildings:[{type:'smithy',level:1},{type:'shop',level:1},{type:'alchemyLab',level:2}]}}};
function spec(name,owner,gold){const purse=crypto.randomUUID();return {name,owner,rations:2,traits:{slotEntry2:purse},items:[{id:purse,name:'Coin purse',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-coin-purse',catalogue:'Coin purse',coinPurse:true}},{id:crypto.randomUUID(),name:'gc',quantity:gold,containedIn:purse}]};}
const {gm,guests:[a,b],relay,errors,close}=await freshR4({map,heroSpecs:[spec('Ada',0,50),spec('Bora',1,5)]});
const point=p=>p.locator('[data-vtt-note-id]').first(),service=p=>p.locator('#point-services'),smith=p=>service(p).locator('details[data-institution=smithy]'),shop=p=>service(p).locator('details[data-institution=shop]'),alchemy=p=>service(p).locator('details[data-institution=alchemyLab]');
const balance=bundle=>bundle.items.filter(x=>x.name==='gc').reduce((n,x)=>n+x.quantity,0);
const row=(p,id)=>smith(p).locator(`[data-merchandise-id="crow-pt3-item-${id}"]`);
const visit=()=>gm.getByRole('button',{name:/^Войти ·/});
let stage='before';try{
 for(const p of [a,b]){await point(p).click();assert.equal(await service(p).isVisible(),false);}
 await visit().click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 for(const p of [a,b]){await service(p).waitFor();assert.equal(await smith(p).evaluate(x=>x.open),true);}
 stage='filtered stock and own gold';assert.match(await service(a).locator('[data-commerce-gold]').innerText(),/50/);assert.match(await service(b).locator('[data-commerce-gold]').innerText(),/5/);
 assert.equal(await smith(a).locator('[data-merchandise-id="crow-pt3-item-bear-trap"]').count(),0);
 await alchemy(a).locator('summary').click();assert.equal(await alchemy(a).locator('[data-merchandise-id="crow-pt3-item-strong-poison"]').count(),1);assert.equal(await alchemy(a).locator('[data-merchandise-id="crow-pt3-item-greater-healing-potion"]').count(),0);
 assert.equal(await row(b,'sword').getByRole('button',{name:'Купить'}).isDisabled(),true);
 stage='purchase';await row(a,'sword').getByRole('button',{name:'Купить'}).click();await service(a).locator('[data-commerce-gold]').filter({hasText:'38'}).waitFor();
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
 const bundleA=await heroBundle(a,'Ada');assert.equal(balance(bundleA),44);assert.ok(!bundleA.items.some(r=>r.gear?.itemId==='crow-pt3-item-sword'&&r.quantity>0));assert.deepEqual(errors,[]);
 console.log('PASS real two guest owners: explicit institution entry; hidden earlier; exact level stock; funds denied; 50→38→44 sale valid only smithy; 5→3→0→1 other owner, same nested purse after F5, exact portable balance; no JS errors');
}catch(e){console.error('BLOCKED',stage,e.message,JSON.stringify(relay.commands).slice(-2000));console.error('A', (await a.locator('body').innerText()).slice(0,2500));throw e;}finally{await close();}
