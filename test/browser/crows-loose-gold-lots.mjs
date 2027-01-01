import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {crowPlaceField,crowPlaces} from '../../scripts/vtt-preview/crow-packing.mjs';
import {looseGoldGear,looseGoldId} from '../../scripts/vtt-preview/crow-money.mjs';
for(const found of [false,true]){
 const map=regionFixture();
 map.map.regions[0].pointOfInterestKinds['2,0']='cave';
 map.map.poiDiscovery={'poi:1:2,0':'passage'};
 map.map.crowsSettlements={starterGranted:true,byPoi:{},institutionSitesByPoi:{'poi:1:2,0':{prosperity:0,buildings:[{type:'smithy',level:1}]}}};
 const gold=crypto.randomUUID(),knife=crypto.randomUUID(),pet=crypto.randomUUID();
 const traits={slotEntry1:gold,slotEntry2:knife};
 const items=[{id:gold,name:'Gold coins',quantity:found?50:250,gear:looseGoldGear(),...(found&&{dungeonFind:{dungeonId:crypto.randomUUID(),turn:1,greedEligibility:'first'}})},{id:knife,name:'Knife',quantity:2,gear:{width:1,stack:2,itemId:'crow-pt3-item-knife',catalogue:'Knife'}}];
 for(const place of crowPlaces.slice(2)){const id=crypto.randomUUID();traits[crowPlaceField(place)]=id;items.push({id,name:'Occupant',quantity:1,gear:{width:1,stack:1}});}
 const name=found?'Bora':'Ada',spec={name,rations:0,traits,items,...(!found&&{pets:[{id:pet,type:'riding-horse',label:'',stamina:10}],cargo:[{entryId:gold,petId:pet,quantity:200,stackSize:250,slotsPerStack:1}]})};
 const {gm,guests:[p],errors,close}=await freshR4({map,heroSpecs:[spec],guestCount:1});
 const point=p=>p.locator('[data-vtt-note-id]').first(),service=p=>p.locator('#point-services');
 const smith=p=>service(p).locator('details[data-institution=smithy]'),cash=p=>service(p).locator('[data-commerce-gold]');
 const openMerchant=async()=>{await tab(p,'hexcrawl');await point(p).click();await service(p).waitFor();if(!await smith(p).evaluate(e=>e.open))await smith(p).locator('summary').click();};
 const checkBundle=async()=>{
  const bundle=await heroBundle(p,name),coins=bundle.items.filter(x=>x.gear?.itemId===looseGoldId&&x.quantity>0);
  assert.equal(bundle.items.find(x=>x.gear?.itemId==='crow-pt3-item-knife').quantity,1);
  if(found){
   assert.equal(coins.length,1);assert.equal(coins[0].quantity,55);assert.equal(coins[0].dungeonFind,undefined);
   assert.deepEqual(coins[0].coinLots.map(l=>[l.quantity,!!l.dungeonFind,l.dungeonFind?.turn]),[[50,true,1],[5,false,undefined]]);
   assert.equal(bundle.hero.crow.slotEntry1,coins[0].id);
   await p.locator('[data-crow-place="pack:1"]').filter({hasText:/Найдено: 50 зм, ход 1/}).waitFor();
  }else{
   assert.deepEqual(coins.map(x=>x.quantity).sort((a,b)=>a-b),[55,200]);
   assert.equal(bundle.cargo.length,1);assert.equal(bundle.cargo[0].quantity,200);
   assert.equal(bundle.cargo[0].entryId,coins.find(x=>x.quantity===200).id);
   assert.equal(bundle.hero.crow.slotEntry1,coins.find(x=>x.quantity===55).id);
  }
 };
 try{
  await gm.getByRole('button',{name:/^Войти ·/}).click();await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
  await openMerchant();await cash(p).filter({hasText:'50 зм'}).waitFor();
  const knives=smith(p).locator('[data-sale-entry]').filter({hasText:'Нож'});
  await knives.getByRole('spinbutton').fill('1');await knives.getByRole('button',{name:'Продать'}).click();
  await cash(p).filter({hasText:'55 зм'}).waitFor();
  await checkBundle();await p.reload();await openMerchant();await cash(p).filter({hasText:'55 зм'}).waitFor();await checkBundle();
  assert.deepEqual(errors,[]);
  console.log('PASS '+(found?'Found 50 + ordinary payout 5 share one slot without changing source lot':'Carried 50 + ordinary payout 5 preserve separate 200-coin pet cargo')+' after real full-pack partial sale and F5.');
 }finally{await close();}
}
