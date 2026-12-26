import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessibleStashes,locateLegacyStashes} from '../scripts/vtt-preview/stash-access.mjs';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {emptyExpedition,expeditionView,readExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
const uid=()=>crypto.randomUUID();
const at={q:0,r:0},away={q:1,r:0};
const owner={id:uid(),name:'Owner',digest:'a'.repeat(64)},stranger={id:uid(),name:'Other',digest:'b'.repeat(64)};
const h1=uid(),h2=uid(),stash=uid(),communal=uid(),pet=uid(),item=uid(),sharedItem=uid(),cargo=uid();
const options=actor=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>actor.digest});
const project=(room,actor)=>roomHeroView(room,'c'.repeat(64),options(actor).digestMap,true);
const act=(room,a,actor=owner,master=false)=>nextRoom(room,{...a,revision:room.state.revision,requestId:a.requestId??uid()},master,options(actor));
function fixture(mode){
 const cards=[h1,h2].map((id,i)=>({id,revision:0,name:'H'+i,description:'',...(mode==='crows'&&{crow:{edition:'PT3',version:1}})}));
 const e={...emptyExpedition(),stores:[{id:stash,owner:h1,name:'Private stash',location:at},{id:communal,owner:'',name:'Common at camp',location:at}]};
 return {state:{mapMode:mode,revision:0,position:at},heroCards:cards,heroAccess:{revision:1,players:[owner,stranger],assignments:{[h1]:owner.id,[h2]:stranger.id}},cells:new Map([at,away].map(p=>[p.q+','+p.r,{...p,height:1}])),pois:new Map(),marks:[],routes:[],history:['0,0'],expedition:e,inventory:{version:1,entries:[{id:item,holder:stash,name:'PRIVATE CONTENT',quantity:3,...(mode==='classic'&&{slot:0})},{id:sharedItem,holder:communal,name:'COMMON CONTENT',quantity:2,...(mode==='classic'&&{slot:0})}],receipts:[],...(mode==='classic'&&{slots:{[stash]:4,[communal]:4}})}};
}
const moved=room=>({...room,state:{...room.state,position:away,revision:room.state.revision+1}});
for(const mode of ['crows','classic'])test(mode+' current hex is required for inventory, assets and both player projections',async()=>{
 let r=fixture(mode);
 assert.deepEqual(accessibleStashes(r).map(s=>s.id),[stash,communal]);
 assert.deepEqual((await project(r,owner)).expedition.stores.map(s=>s.id),[stash,communal]);
 assert.deepEqual((await project(r,stranger)).expedition.stores.map(s=>s.id),[communal]);
 const seen=await project(r,stranger);assert.ok(JSON.stringify(seen).includes('COMMON CONTENT'));assert.ok(!JSON.stringify(seen).includes('PRIVATE CONTENT'));
 assert.equal((await act(r,{kind:'inventory-spend',entryId:item,quantity:1},stranger)),null);
 const stockKind=mode==='crows'?'inventory-add':'classic-inventory-add';
 const add={kind:stockKind,holder:communal,name:'More',quantity:1,...(mode==='classic'&&{slot:1})};
 const accepted=await act(r,add,stranger);assert.ok(accepted);r=accepted;
 const before=r.inventory.entries;
 const remote=moved(r);
 for(const actor of [owner,stranger]){
  const view=await project(remote,actor);
  assert.deepEqual(view.expedition.stores,[]);
  assert.ok(!JSON.stringify(view).includes('COMMON CONTENT'));assert.ok(!JSON.stringify(view).includes('PRIVATE CONTENT'));
  assert.equal(await act(remote,add,actor),null);
  assert.equal(await act(remote,{kind:'inventory-spend',entryId:sharedItem,quantity:1},actor),null);
  const transferKind=mode==='crows'?'inventory-transfer':'classic-inventory-transfer';
  assert.equal(await act(remote,{kind:transferKind,entryId:sharedItem,holder:actor===owner?h1:h2,quantity:1},actor),null);
 }
 assert.deepEqual(expeditionView(remote).stores,[],'GM has no remote storage access either');
 assert.equal(await act(remote,add,owner,true),null);
 assert.equal(await act(remote,{kind:'inventory-spend',entryId:item,quantity:1},owner,true),null);
 assert.deepEqual(remote.inventory.entries,before,'rejection does not discard items');
 const back={...remote,state:{...remote.state,position:at,revision:remote.state.revision+1},expedition:readExpedition(structuredClone(remote.expedition),remote.heroCards)};
 const view=await project(back,owner);assert.ok(JSON.stringify(view).includes('PRIVATE CONTENT'));
 assert.deepEqual(back.inventory.entries,before);
});

test('legacy shared and unlocated stock migrates once without losing ids, quantities, purse links, pet cargo, or Classic slots',()=>{
 for(const mode of ['crows','classic']){
  const r=fixture(mode),purse=uid(),coin=uid();
  const legacy={...r,expedition:{...r.expedition,assets:[{id:pet,holder:'shared',name:'Donkey',kind:'pet',seats:0,speed:0}],stores:[{id:stash,owner:h1,name:'Old place'}]},inventory:{...r.inventory,entries:[{...r.inventory.entries[0],holder:'shared'},{id:cargo,holder:pet,name:'Pet cargo',quantity:9,...(mode==='classic'&&{slot:0})}],...(mode==='classic'&&{slots:{shared:4,[pet]:3}})},...(mode==='crows'&&{roster:{pets:[{id:uid(),heroId:h1,stashId:'shared'}],cargo:[]}})};
  if(mode==='crows'){legacy.inventory.entries=legacy.inventory.entries.map(row=>row.id===cargo?{...row,holder:'shared'}:row);legacy.inventory.entries.push({id:purse,holder:'shared',name:'Coin purse',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-coin-purse',catalogue:'Coin purse',coinPurse:true}},{id:coin,holder:'shared',name:'gc',quantity:17,containedIn:purse});legacy.roster.cargo=[{entryId:cargo,petId:legacy.roster.pets[0].id,quantity:9,stackSize:1,slotsPerStack:1}];}
  const unplaced={...legacy,state:{...legacy.state,position:null}};
  const normalized=locateLegacyStashes(unplaced), migrated=normalized.expedition.stores.find(s=>s.legacyShared);
  assert.ok(migrated);assert.equal(migrated.location,undefined);assert.deepEqual(accessibleStashes(normalized),[]);
  const placed=locateLegacyStashes({...normalized,state:{...normalized.state,position:at}});
  assert.deepEqual(placed.expedition.stores.find(s=>s.id===migrated.id).location,at);
  assert.deepEqual(placed.expedition.stores.find(s=>s.id===stash).location,at);
  assert.deepEqual(placed.inventory.entries.map(x=>[x.id,x.quantity]),legacy.inventory.entries.map(x=>[x.id,x.quantity]));
  assert.equal(placed.inventory.entries[0].holder,migrated.id);assert.equal(placed.expedition.assets[0].holder,migrated.id);
  assert.equal(placed.inventory.entries[1].holder,mode==='classic'?pet:migrated.id);
  if(mode==='classic'){assert.deepEqual(placed.inventory.slots,{[migrated.id]:4,[pet]:3});assert.deepEqual(readStoredInventory(placed.inventory,[...placed.heroCards,...placed.expedition.stores,{id:pet}],true),placed.inventory);}
  else {assert.equal(placed.roster.pets[0].stashId,migrated.id);assert.deepEqual(placed.roster.cargo,legacy.roster.cargo);assert.equal(placed.inventory.entries.find(x=>x.id===coin).containedIn,purse);assert.equal(placed.inventory.entries.find(x=>x.id===coin).quantity,17);assert.deepEqual(readStoredInventory(placed.inventory,[...placed.heroCards,...placed.expedition.stores]),placed.inventory);}
  assert.equal(locateLegacyStashes(placed),placed);
  const traveled=locateLegacyStashes(moved(placed));assert.equal(traveled.expedition.stores.find(s=>s.id===migrated.id).location.q,0);
  assert.deepEqual(accessibleStashes(traveled),[]);
 }
 const empty={state:{mapMode:'crows',position:at},expedition:emptyExpedition(),heroCards:[]};
 assert.equal(locateLegacyStashes(empty),empty);assert.deepEqual(accessibleStashes(empty),[]);
});

test('private home is anchored at the linked village, not at every new party position',()=>{
 const r=fixture('crows'),village=uid();r.heroCards[0].crow.villageId=village;
 r.pois=new Map([['1,0',[{...away,noteId:village}]]]);
 r.expedition.stores=[{id:stash,owner:h1,name:'Home',home:true}];
 const home=locateLegacyStashes(r);assert.deepEqual(home.expedition.stores[0].location,away);
 assert.deepEqual(accessibleStashes(home),[]);assert.equal(accessibleStashes(moved(home))[0].id,stash);
});

test('remote stored pets and their cargo cannot be edited, moved, unloaded or taken by master or owner',async()=>{
 let r=fixture('crows');
 r.inventory.entries[0]={...r.inventory.entries[0],gear:{width:1,stack:1}};
 r.roster={version:1,passengerSlots:10,cargo:[{entryId:item,petId:pet,quantity:3,stackSize:1,slotsPerStack:1}],receipts:[],members:[],vehicles:[],pets:[{id:pet,heroId:h1,type:'elephant',label:'Private elephant',stamina:5,stashId:stash}]};
 const stale={kind:'expedition',op:'move',asset:pet,holder:h1,revision:r.state.revision,requestId:uid()};
 const far=moved(r);
 assert.equal(await nextRoom(far,stale,false,options(owner)),null);
 for(const actor of [owner,stranger])for(const master of [false,true]){
  assert.equal(await act(far,{kind:'expedition',op:'move',asset:pet,holder:h1},actor,master),null);
  assert.equal(await act(far,{kind:'roster-set-pet-stamina',petId:pet,stamina:4},actor,master),null);
  assert.equal(await act(far,{kind:'roster-set-cargo',entryId:item,vehicleId:null},actor,master),null);
  assert.equal(await act(far,{kind:'roster-transfer-stash-cargo',entryId:item,petId:pet,stashId:stash,direction:'unload',quantity:1},actor,master),null);
 }
 assert.deepEqual((await project(far,owner)).roster.petSheets,[]);
 assert.ok(!JSON.stringify(await project(far,owner)).includes('Private elephant'));
 assert.equal(far.inventory.entries[0].quantity,3);assert.equal(far.roster.cargo[0].quantity,3);
 const back={...far,state:{...far.state,position:at}};
 const visible=await project(back,owner);assert.equal(visible.roster.petSheets[0].id,pet);assert.equal(visible.roster.petSheets[0].cargoLoads[0].quantity,3);
});

test('current stash cannot silently reserve active vehicle cargo; legacy shared vehicle reservation unloads into the migrated stock',async()=>{
 const vehicle=uid(),r=fixture('crows');
 r.roster={version:1,passengerSlots:10,cargo:[],receipts:[],members:[],vehicles:[{id:vehicle,type:'cart',label:'Cart',cargoSlots:0}]};
 assert.equal(await act(r,{kind:'roster-set-cargo',entryId:item,vehicleId:vehicle,quantity:1,stackSize:1,slotsPerStack:1},owner,true),null);
 assert.equal((await project(r,owner)).roster.cargoStock.some(x=>x.id===item||x.id===sharedItem),false);
 const legacy={...r,inventory:{...r.inventory,entries:r.inventory.entries.map(row=>row.id===item?{...row,holder:'shared'}:row)},roster:{...r.roster,cargo:[{entryId:item,vehicleId:vehicle,quantity:1,stackSize:1,slotsPerStack:1}]}};
 const migrated=locateLegacyStashes(legacy),old=migrated.expedition.stores.find(s=>s.legacyShared);
 assert.equal(migrated.inventory.entries[0].holder,old.id);assert.equal(migrated.inventory.entries[0].quantity,3);
 assert.deepEqual(migrated.roster.cargo,[],'old traveling reservation is released without removing stock');
});
