import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buyCrowInstitutionItem,sellCrowInstitutionItem,projectCrowMerchandise,projectCrowSales,crowPurchaseGold} from '../scripts/vtt-preview/crow-institution-purchase.mjs';
import {activeCrowVillage} from '../scripts/vtt-preview/crow-institution-visits.mjs';
import {readStoredInventory,applyCrowStock} from '../scripts/vtt-preview/inventory.mjs';
import {looseGoldGear,looseGoldId,crowGoldRows,creditCrowGold} from '../scripts/vtt-preview/crow-money.mjs';
import {crowPlaces,setCrowPlace,crowPlacement} from '../scripts/vtt-preview/crow-packing.mjs';
function fixture({gold=200,full=false,foreign=false,prosperity=0}={}){
 const id=crypto.randomUUID(),actor=crypto.randomUUID(),noteId=crypto.randomUUID(),visitId=crypto.randomUUID(),locator='poi:1:0,0',purse=crypto.randomUUID(),cash=crypto.randomUUID();
 const hero={id,name:'Mira',revision:0,crow:{version:1,edition:'PT3',slotEntry1:purse,villageId:foreign?crypto.randomUUID():noteId}};
 const inventory={version:1,entries:[{id:purse,holder:id,name:'Coin purse',quantity:1,gear:{width:1,stack:1,coinPurse:true,catalogue:'Coin purse',itemId:'crow-pt3-item-coin-purse'}},{id:cash,holder:id,name:'gc',quantity:gold,containedIn:purse}],receipts:[]};
 if(full)for(const place of crowPlaces.slice(1)){const row={id:crypto.randomUUID(),holder:id,quantity:1,name:'Occupant',gear:{width:1,stack:1}};hero.crow=setCrowPlace(hero.crow,row.id,place);inventory.entries.push(row);}
 const site={prosperity,buildings:[{type:'smithy',level:1},{type:'shop',level:3}]};
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:1},routeInputRevision:3,heroCards:[hero],inventory,pois:new Map([['0,0',[{q:0,r:0,noteId,discovery:'passage',visibilityKey:'poi:'+locator+':village'}]]]),authorSave:{map:{crowsSettlements:{byPoi:{[locator]:{...site,home:true}}}}},villageVisit:{id:visitId,locator,noteId,position:{q:0,r:0}}};
 const cmd=(r,offer='crow-pt3-item-sword',price=12,quantity=1,building='smithy')=>({id,village:noteId,villageVisitBasis:visitId,routeBasis:3,requestId:crypto.randomUUID(),building,level:building==='shop'?3:1,offer,quantity,price,revision:r.state.revision});
 const buy=(r,a,options={})=>buyCrowInstitutionItem(r,a,actor,[hero],options);
 const sell=(r,a,options={})=>sellCrowInstitutionItem(r,a,actor,[hero],options);
 return {id,actor,hero,room,cmd,buy,sell};
}
test('canonical purchase and sale are atomic, correct vendor, money and idempotent',()=>{
 const {id,room,cmd,buy,sell}=fixture();const a=cmd(room);const next=buy(room,a);assert.ok(next);assert.equal(crowPurchaseGold(next,id),188);assert.equal(next.inventory.entries.find(r=>r.id===a.requestId).gear.itemId,a.offer);assert.equal(buy(next,a),next);
 const visit=activeCrowVillage(next);const offers=projectCrowSales(next,visit,next.heroCards[0]);assert.ok(offers.some(o=>o.entryId===a.requestId&&o.type==='smithy'));assert.ok(!offers.some(o=>o.entryId===a.requestId&&o.type==='shop'));
 const b={...cmd(next,undefined,6),entryId:a.requestId};assert.equal(sell(next,{...b,building:'shop',level:3}),null);
 const sold=sell(next,b);assert.ok(sold);assert.equal(crowPurchaseGold(sold,id),194);assert.equal(sold.inventory.entries.find(r=>r.id===a.requestId).quantity,0);assert.equal(sell(sold,b),sold);assert.deepEqual(readStoredInventory(sold.inventory,sold.heroCards),sold.inventory);
});
test('no gold, no slot, stale/foreign/away/forged price are rejected with no partial state write',()=>{
 for(const [f,code] of [[fixture({gold:2}),'crow-purchase-funds'],[fixture({full:true}),'crow-purchase-space']]){let reason;assert.equal(f.buy(f.room,f.cmd(f.room),{rejected:r=>reason=r}),null);assert.equal(reason,code);}
 const f=fixture({foreign:true});const a=f.cmd(f.room);assert.equal(f.buy(f.room,a),null);assert.ok(f.buy(f.room,{...a,price:14}));
 assert.equal(buyCrowInstitutionItem(f.room,{...a,price:14},crypto.randomUUID(),[]),null);assert.equal(f.buy(f.room,{...a,price:14,revision:0}),null);assert.equal(f.buy({...f.room,villageVisit:undefined},{...a,price:14}),null);
});
test('merchant stock checks repeated expensive purchase once; no charge on failed stock roll, no repeat reroll',()=>{
 const f=fixture({gold:500});const a=f.cmd(f.room,'crow-pt3-item-shield',100);const next=f.buy(f.room,a);assert.ok(next);const b=f.cmd(next,'crow-pt3-item-shield',100);const fail=f.buy(next,b,{random:()=>.9});assert.ok(fail);assert.equal(crowPurchaseGold(fail,f.id),400);assert.equal(fail.inventory.entries.find(r=>r.id===b.requestId),undefined);assert.equal(f.buy(fail,b,{random:()=>0}),fail);assert.equal(f.buy(fail,f.cmd(fail,'crow-pt3-item-shield',100)),null);assert.equal(projectCrowMerchandise(fail,activeCrowVillage(fail)).find(x=>x.type==='smithy'&&x.id==='crow-pt3-item-shield').remaining,'soldout');
});
test('capstone buy 3 get 1: one atomic order grants separate valid stacks',()=>{
 const f=fixture({prosperity:10});const a=f.cmd(f.room,'crow-pt3-item-torch',6,3,'shop');const next=f.buy(f.room,a);assert.ok(next);assert.equal(next.inventory.entries.filter(x=>x.gear?.itemId==='crow-pt3-item-torch').reduce((n,r)=>n+r.quantity,0),4);assert.equal(crowPurchaseGold(next,f.id),194);
});
const addStock=(room,hero,place,name,quantity,gear)=>{const row={id:crypto.randomUUID(),holder:hero.id,name,quantity,...(gear&&{gear})};room.inventory.entries.push(row);hero.crow=setCrowPlace(hero.crow,row.id,place);return row;};
const fillRemaining=(room,hero)=>{
 const slots=crowPlacement(hero.crow,room.inventory.entries).occupied;
 for(const place of crowPlaces.filter(p=>!slots.has(p)))addStock(room,hero,place,'Occupant',1,{width:1,stack:1});
};
test('typed loose gold purchases with no purse, freeing the exact occupied slot; custom lookalikes and remote cargo are not money',()=>{
 const f=fixture({gold:0}),{room,hero,id}=f;
 room.inventory.entries=[];delete hero.crow.slotEntry1;
 const cash=addStock(room,hero,'pack:1','Gold coins',12,looseGoldGear());
 addStock(room,hero,'pack:2','gc',99);
 addStock(room,hero,'pack:3','Gold coins',50,{width:1,stack:500,iconId:'shiny-purse'});
 const cargo=addStock(room,hero,'pack:4','Gold coins',250,looseGoldGear());
 room.roster={cargo:[{entryId:cargo.id,quantity:250}]};
 // The completely reserved stock is physically not in the hero's pack.
 delete hero.crow.slotEntry4;
 fillRemaining(room,hero);
 assert.equal(crowPurchaseGold(room,id),12);
 const a=f.cmd(room);const next=f.buy(room,a);assert.ok(next);
 assert.equal(crowPurchaseGold(next,id),0);
 assert.equal(next.inventory.entries.find(r=>r.id===cash.id).quantity,0);
 assert.equal(next.inventory.entries.find(r=>r.id===cargo.id).quantity,250);
 assert.equal(next.heroCards[0].crow.slotEntry1,a.requestId);
 assert.equal(f.buy(next,a),next);
 assert.deepEqual(readStoredInventory(next.inventory,next.heroCards),next.inventory);
});
test('payout fills a 499 purse, a 249 loose stack, then uses the sold item slot for the remainder',()=>{
 const f=fixture({gold:499}),{room,hero,id}=f;
 const loose=addStock(room,hero,'pack:2','Gold coins',249,looseGoldGear());
 const sword=addStock(room,hero,'pack:3','Sword',1,{width:1,stack:1,itemId:'crow-pt3-item-sword',catalogue:'Sword'});
 fillRemaining(room,hero);
 const receipt={...f.cmd(room,undefined,6),entryId:sword.id};
 const sold=f.sell(room,receipt);assert.ok(sold);
 assert.equal(sold.inventory.entries.find(r=>r.containedIn).quantity,500);
 assert.equal(sold.inventory.entries.find(r=>r.id===loose.id).quantity,250);
 const newRow=sold.inventory.entries.find(r=>r.gear?.itemId===looseGoldId&&r.id!==loose.id);
 assert.equal(newRow.quantity,4);assert.equal(sold.heroCards[0].crow.slotEntry3,newRow.id);
 assert.equal(crowPurchaseGold(sold,id),754);
 assert.equal(f.sell(sold,receipt),sold);
 assert.equal(sold.inventory.entries.find(r=>r.id===sword.id).quantity,0);
 assert.equal(room.inventory.entries.find(r=>r.id===sword.id).quantity,1);
 assert.deepEqual(readStoredInventory(sold.inventory,sold.heroCards),sold.inventory);
});
test('full purse and all slots occupied denies partial sale atomically when the sold stack remains',()=>{
 const f=fixture({gold:499}),{room,hero,id}=f;
 const loose=addStock(room,hero,'pack:2','Gold coins',249,looseGoldGear());
 const knives=addStock(room,hero,'pack:3','Knife',2,{width:1,stack:2,itemId:'crow-pt3-item-knife',catalogue:'Knife'});
 fillRemaining(room,hero);
 const a={...f.cmd(room,undefined,5),entryId:knives.id};
 const before=structuredClone(room);let reason;
 assert.equal(f.sell(room,a,{rejected:r=>reason=r}),null);assert.equal(reason,'crow-sale-space');
 assert.deepEqual(room,before);assert.equal(crowPurchaseGold(room,id),748);
 // Selling the entire stack frees a cell. Until that succeeds no partial
 // purse/loose credit or receipt exists.
 const sold=f.sell(room,{...a,quantity:2,price:10});assert.ok(sold);
 assert.equal(crowPurchaseGold(sold,id),758);
 assert.equal(sold.inventory.entries.find(r=>r.id===loose.id).quantity,250);
});
test('paying into loose stacks when no purse exists, preserving cargo reservations and source lots',()=>{
 const f=fixture({gold:0}),{room,hero,id}=f;
 room.inventory.entries=[];delete hero.crow.slotEntry1;
 const source=addStock(room,hero,'pack:1','Gold coins',249,looseGoldGear());
 room.roster={cargo:[{entryId:source.id,quantity:200}]};
 const paid=creditCrowGold(room,id,503);assert.ok(paid);
 assert.equal(paid.inventory.entries.find(r=>r.id===source.id).quantity,250);
 const received=paid.inventory.entries.filter(r=>r.id!==source.id);
 assert.deepEqual(received.map(r=>r.quantity),[250,250,2]);
 assert.equal(crowPurchaseGold({...room,...paid},id),552);
});
test('sale proceeds do not change a previously found loose or purse lot',()=>{
 const f=fixture({gold:499}),{room,hero,id}=f;
 const mark={dungeonId:crypto.randomUUID(),turn:1};
 room.inventory.entries.find(r=>r.containedIn).dungeonFind=mark;
 const found=addStock(room,hero,'pack:2','Gold coins',249,looseGoldGear());found.dungeonFind=mark;
 const paid=creditCrowGold(room,id,6);assert.ok(paid);
 const entries=paid.inventory.entries;
 assert.equal(entries.find(r=>r.id===found.id).quantity,249);
 assert.equal(entries.find(r=>r.dungeonFind&&r.containedIn).quantity,499);
 assert.equal(entries.find(r=>!r.dungeonFind&&r.containedIn).quantity,1);
 assert.equal(entries.find(r=>!r.dungeonFind&&r.gear?.itemId===looseGoldId).quantity,5);
 assert.equal(crowPurchaseGold({...room,...paid},id),754);
 assert.deepEqual(readStoredInventory(paid.inventory,paid.heroCards),paid.inventory);
});
test('unambiguous old tagged currency migrates, same-name custom rows do not; typed stack cap and ordinary transfer enforced',()=>{
 const f=fixture({gold:0}),{room,hero,id}=f;
 const old=addStock(room,hero,'pack:2','gc',23,{width:1,stack:250,catalogue:'gc'});
 const fake=addStock(room,hero,'pack:3','gc',31);
 const inventory=readStoredInventory(room.inventory,room.heroCards);
 assert.deepEqual(inventory.entries.find(r=>r.id===old.id).gear,looseGoldGear());
 assert.equal(inventory.entries.find(r=>r.id===fake.id).gear,undefined);
 assert.equal(crowPurchaseGold({...room,inventory},id),23);
 assert.throws(()=>readStoredInventory({...inventory,entries:inventory.entries.map(r=>r.id===old.id?{...r,quantity:251}:r)},room.heroCards),/Invalid public Crows item/);
 const action={kind:'inventory-add',holder:id,itemId:looseGoldId,quantity:251,requestId:crypto.randomUUID(),revision:room.state.revision};
 assert.equal(applyCrowStock(inventory,room.heroCards,[],action,'master',()=>true,room.state.revision),null);
 const newId=crypto.randomUUID(),added=applyCrowStock(inventory,room.heroCards,[],{...action,quantity:250,requestId:newId},'master',()=>true,room.state.revision);
 assert.ok(added);
 assert.equal(crowPurchaseGold({...room,...added},id),273);
 const moved=applyCrowStock(added.inventory,added.heroCards,[],{kind:'inventory-place',entryId:newId,holder:id,quantity:25,place:'pack:5',requestId:crypto.randomUUID(),revision:room.state.revision},'master',()=>true,room.state.revision);
 assert.ok(moved);
 assert.equal(crowPurchaseGold({...room,...moved},id),273);
 assert.deepEqual(readStoredInventory(moved.inventory,moved.heroCards),moved.inventory);
});

test('hero still at its own village home may buy without party membership; remote home cannot',()=>{
 const f=fixture(),profile={id:f.id,away:true},atHome={...f.room,expedition:{profiles:[profile],stores:[]}};
 const paid=f.buy(atHome,f.cmd(atHome));assert.ok(paid);assert.equal(crowPurchaseGold(paid,f.id),188);
 const otherHome={...atHome,heroCards:[{...f.hero,crow:{...f.hero.crow,villageId:crypto.randomUUID()}}]};assert.equal(f.buy(otherHome,f.cmd(otherHome)),null);const wrongLocation={...atHome,expedition:{profiles:[profile],stores:[{home:true,owner:f.id,location:{q:1,r:0}}]}};assert.equal(f.buy(wrongLocation,f.cmd(wrongLocation)),null);
 const {villageId,...old}=f.hero.crow;const legacy={...atHome,heroCards:[{...f.hero,crow:old}],expedition:{profiles:[profile],stores:[{home:true,owner:f.id,location:{q:0,r:0}}]}};
 assert.ok(f.buy(legacy,f.cmd(legacy)));assert.equal(f.buy({...legacy,expedition:{...legacy.expedition,stores:[{home:true,owner:f.id,location:{q:1,r:0}}]}},f.cmd(legacy)),null);
});

test('typed material sale uses canonical 20gc, actual eligibility and home/foreign percentages',()=>{
 for(const foreign of [false,true]){
  const f=fixture({gold:10,foreign,prosperity:5}); const {room,id}=f;
  const site=room.authorSave.map.crowsSettlements.byPoi['poi:1:0,0'];
  site.buildings.push({type:'alchemyLab',level:1},{type:'enchanter',level:1},{type:'auctionHouse',level:1});
  const material=(type,slot,quantity)=>{const entry={id:crypto.randomUUID(),holder:id,quantity,name:type+' Part',gear:{width:1,stack:5,itemId:'crow-pt3-item-creature-part-'+type}};room.inventory.entries.push(entry);room.heroCards[0].crow=setCrowPlace(room.heroCards[0].crow,entry.id,slot);return entry;};
  const demon=material('demon','pack:2',3),animal=material('animal','pack:3',2),elemental=material('elemental','pack:4',1);
  const visit=activeCrowVillage(room), offers=projectCrowSales(room,visit,room.heroCards[0]);
  assert.equal(offers.find(o=>o.type==='alchemyLab'&&o.entryId===demon.id).price,20);
  assert.equal(offers.find(o=>o.type==='alchemyLab'&&o.entryId===animal.id),undefined);
  assert.equal(offers.find(o=>o.type==='auctionHouse'&&o.entryId===elemental.id).mode,'request');
  const price=foreign?12:33, command={...f.cmd(room,undefined,price,3,'alchemyLab'),entryId:demon.id};
  assert.equal(f.sell(room,{...command,price:45}),null);
  let reason;const sold=f.sell(room,command,{rejected:x=>reason=x});assert.ok(sold,JSON.stringify({foreign,reason,price,offer:offers.find(o=>o.type==='alchemyLab'&&o.entryId===demon.id)}));assert.equal(crowPurchaseGold(sold,id),10+price);assert.equal(sold.inventory.entries.find(x=>x.id===demon.id).quantity,0);
  assert.equal(sold.inventory.entries.find(x=>x.id===animal.id).quantity,2);assert.equal(f.sell(sold,command),sold);
  assert.equal(f.buy(room,f.cmd(room,'crow-pt3-item-creature-part-elemental',3000,1,'auctionHouse')),null);
  assert.deepEqual(readStoredInventory(sold.inventory,sold.heroCards),sold.inventory);
  assert.equal(sold.heroCards[0].crow.xp,room.heroCards[0].crow.xp);
 }
});
