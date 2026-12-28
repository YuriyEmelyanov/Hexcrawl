import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buyCrowInstitutionItem,sellCrowInstitutionItem,projectCrowMerchandise,projectCrowSales,crowPurchaseGold} from '../scripts/vtt-preview/crow-institution-purchase.mjs';
import {activeCrowVillage} from '../scripts/vtt-preview/crow-institution-visits.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {crowPlaces,setCrowPlace} from '../scripts/vtt-preview/crow-packing.mjs';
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
test('purse capacity denies sale atomically',()=>{
 const f=fixture({gold:500}),a=f.cmd(f.room);const bought=f.buy(f.room,a);const full={...bought,inventory:{...bought.inventory,entries:bought.inventory.entries.map(r=>r.name==='gc'?{...r,quantity:500}:r)}};
 const b={...f.cmd(full,undefined,6),entryId:a.requestId};let reason;assert.equal(f.sell(full,b,{rejected:r=>reason=r}),null);assert.equal(reason,'crow-sale-purse');assert.equal(full.inventory.entries.find(r=>r.id===a.requestId).quantity,1);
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
