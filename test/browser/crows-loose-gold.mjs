import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {crowPlaceField,crowPlaces} from '../../scripts/vtt-preview/crow-packing.mjs';
import {looseGoldGear,looseGoldId} from '../../scripts/vtt-preview/crow-money.mjs';

const map=regionFixture();
map.map.regions[0].pointOfInterestKinds['2,0']='cave';
map.map.poiDiscovery={'poi:1:2,0':'passage'};
map.map.crowsSettlements={starterGranted:true,byPoi:{},institutionSitesByPoi:{'poi:1:2,0':{prosperity:0,buildings:[{type:'smithy',level:1},{type:'shop',level:1}]}}};
const purse=crypto.randomUUID(),loose=crypto.randomUUID(),knife=crypto.randomUUID(),sword=crypto.randomUUID();
const bora={name:'Bora',owner:1,rations:0,traits:{slotEntry1:purse,slotEntry2:loose,slotEntry3:knife,slotEntry4:sword},items:[
 {id:purse,name:'Coin purse',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-coin-purse',catalogue:'Coin purse',coinPurse:true}},
 {id:crypto.randomUUID(),name:'gc',quantity:499,containedIn:purse},
 {id:loose,name:'Gold coins',quantity:249,gear:looseGoldGear()},
 {id:knife,name:'Knife',quantity:2,gear:{width:1,stack:2,itemId:'crow-pt3-item-knife',catalogue:'Knife'}},
 {id:sword,name:'Sword',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-sword',catalogue:'Sword'}}
]};
for(const place of crowPlaces.slice(4)){
 const id=crypto.randomUUID();
 bora.traits[crowPlaceField(place)]=id;
 bora.items.push({id,name:'Occupant',quantity:1,gear:{width:1,stack:1}});
}
const {gm,guests:[a,b],relay,errors,close}=await freshR4({map,heroSpecs:[{name:'Ada',owner:0,rations:0},bora]});
const point=p=>p.locator('[data-vtt-note-id]').first(),service=p=>p.locator('#point-services');
const smith=p=>service(p).locator('details[data-institution=smithy]');
const cash=p=>service(p).locator('[data-commerce-gold]');
const button=(p,id)=>smith(p).locator('[data-merchandise-id="crow-pt3-item-'+id+'"]').getByRole('button',{name:'Купить'});
const sale=(p,label)=>smith(p).locator('[data-sale-entry]').filter({hasText:label});
const own=p=>p.locator('#assigned-hero-form'),pack=p=>own(p).locator('.crow-position-pack');
const moneyItems=bundle=>bundle.items.filter(r=>r.gear?.itemId===looseGoldId&&r.quantity>0);
const amount=bundle=>moneyItems(bundle).reduce((n,r)=>n+r.quantity,0)+bundle.items.filter(r=>r.containedIn&&r.name==='gc').reduce((n,r)=>n+r.quantity,0);
const openMerchant=async p=>{
 await tab(p,'hexcrawl');await point(p).click();await service(p).waitFor();
 if(!await smith(p).evaluate(e=>e.open))await smith(p).locator('summary').click();
};
let stage='typed currency picker';
try{
 // Desktop master, one desktop-sized guest, one touchscreen mobile guest.
 await a.setViewportSize({width:1363,height:936});
 await tab(a,'characters');await a.getByRole('button',{name:'Ada',exact:true}).click();
 await own(a).locator('[data-section=sheet]').click();
 await pack(a).locator('[data-crow-place="pack:1"]').click();
 const form=pack(a).locator('[data-inventory-action=inventory-add]');
 await form.getByRole('textbox',{name:'Название'}).fill('gc');
 await form.locator('[data-crow-catalogue-choice="'+looseGoldId+'"]').click();
 const detail=form.locator('[data-compendium-item-id="'+looseGoldId+'"]');
 assert.match(await detail.innerText(),/Стопка: 250/);
 assert.equal(await form.getByRole('spinbutton',{name:'Количество'}).getAttribute('max'),'250');
 await form.getByRole('spinbutton',{name:'Количество'}).fill('12');
 await form.getByRole('button',{name:'Добавить вещь'}).click();
 const first=pack(a).locator('[data-crow-place="pack:1"]');
 await first.filter({hasText:/Золотые монеты.*12/}).waitFor();
 assert.equal(await first.getAttribute('data-crow-item-kind'),'money');
 // Same exact name *without* choosing the catalogue remains a custom item.
 await pack(a).locator('[data-crow-place="pack:2"]').click();
 await form.getByRole('textbox',{name:'Название'}).fill('gc');
 await form.getByRole('spinbutton',{name:'Количество'}).fill('99');
 await form.getByRole('button',{name:'Добавить вещь'}).click();
 await pack(a).locator('[data-crow-place="pack:2"]').filter({hasText:/gc.*99/}).waitFor();
 assert.equal(await pack(a).locator('[data-crow-place="pack:2"]').getAttribute('data-crow-item-kind'),'item');
 const initial=await heroBundle(a,'Ada');assert.equal(amount(initial),12);
 assert.equal(initial.items.find(r=>r.name==='gc').gear,undefined);
 
 stage='shopping with no purse and two distinct owners';
 await tab(gm,'hexcrawl');
 await gm.getByRole('button',{name:/^Войти ·/}).click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 await Promise.all([openMerchant(a),openMerchant(b)]);
 await cash(a).filter({hasText:'12 зм'}).waitFor();await cash(b).filter({hasText:'748 зм'}).waitFor();
 await button(a,'sword').click();await cash(a).filter({hasText:'0 зм'}).waitFor();assert.equal(await button(a,'sword').isDisabled(),true);
 assert.match(await cash(b).innerText(),/748/);
 const purchased=await heroBundle(a,'Ada');assert.equal(amount(purchased),0);
 assert.ok(purchased.items.some(r=>r.gear?.itemId==='crow-pt3-item-sword'&&r.quantity===1));
 assert.equal(purchased.items.find(r=>r.name==='gc').quantity,99);
 
 stage='no-purse sale and reconnect';
 await a.reload();await openMerchant(a);
 await sale(a,'Меч').getByRole('button',{name:'Продать'}).click();
 await cash(a).filter({hasText:'6 зм'}).waitFor();
 const sold=await heroBundle(a,'Ada');assert.equal(amount(sold),6);assert.deepEqual(moneyItems(sold).map(r=>r.quantity),[6]);
 assert.equal(sold.items.find(r=>r.name==='gc').quantity,99);
 
 stage='capacity failure is atomic';
 await openMerchant(b);
 const knives=sale(b,'Нож');
 await knives.getByRole('spinbutton').fill('1');
 const before=relay.commands.filter(c=>c.kind==='crow-institution-sale').length;
 await knives.getByRole('button',{name:'Продать'}).click();
 await b.waitForFunction(()=>document.body.innerText.includes('Нет места для монет'));
 assert.equal(relay.commands.filter(c=>c.kind==='crow-institution-sale').length,before+1);
 assert.match(await cash(b).innerText(),/748/);
 const unchanged=await heroBundle(b,'Bora');assert.equal(amount(unchanged),748);
 assert.equal(unchanged.items.find(r=>r.gear?.itemId==='crow-pt3-item-knife').quantity,2);
 
 stage='full pack payment splits into old purse, loose stack and sold slot';
 await openMerchant(b);
 await sale(b,'Меч').getByRole('button',{name:'Продать'}).click();
 await cash(b).filter({hasText:'754 зм'}).waitFor();
 const result=await heroBundle(b,'Bora');
 assert.equal(amount(result),754);
 assert.equal(result.items.find(r=>r.containedIn).quantity,500);
 assert.deepEqual(moneyItems(result).map(r=>r.quantity).sort((a,b)=>a-b),[4,250]);
 assert.equal(result.hero.crow.slotEntry4,moneyItems(result).find(r=>r.quantity===4).id);
 assert.ok(!result.items.some(r=>r.gear?.itemId==='crow-pt3-item-sword'&&r.quantity>0));
 await b.reload();await openMerchant(b);await cash(b).filter({hasText:'754 зм'}).waitFor();
 await openMerchant(a);await cash(a).filter({hasText:'6 зм'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS real GM and two players: typed picker 250 cap, exact loose purchase 12→0, custom gc ignored, no-purse sale 0→6, partial sale no-space atomic, 499+249+6→500+250+4 in sold slot, F5 and owner isolation.');
}catch(e){console.error(stage,e.message,JSON.stringify(relay.commands).slice(-2000));console.error('A', (await a.locator('body').innerText()).slice(0,2500));console.error('B', (await b.locator('body').innerText()).slice(0,2500));throw e;}finally{await close();}
