import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {crowCarriedInventory,readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {readStoredRoster} from '../scripts/vtt-preview/roster.mjs';

function fixture({stabled=false,quantity=3,gear={width:2,stack:2}}={}){
  const uid=()=>crypto.randomUUID();
  const person={id:uid(),name:'Owner',digest:'a'.repeat(64)},stranger={id:uid(),name:'Other',digest:'b'.repeat(64)};
  const hero=uid(), other=uid(), home=uid(), second=uid(), privateStore=uid(), donkey=uid(), otherPet=uid(), entry=uid(), privateEntry=uid();
  const fullPack=Array.from({length:10},(_,i)=>({id:uid(),holder:hero,name:'Block '+i,quantity:1}));
  const position={q:0,r:0}, options=actor=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>actor.digest});
  const room={
    state:{position,mapMode:'crows',revision:0},
    heroCards:[{id:hero,revision:0,name:'Crow',description:'',crow:{edition:'PT3',version:1,
      ...Object.fromEntries(fullPack.map((row,i)=>['slotEntry'+(i+1),row.id]))}},
      {id:other,revision:0,name:'Other',description:''}],
    heroAccess:{revision:1,players:[person,stranger],assignments:{[hero]:person.id,[other]:stranger.id}},
    cells:new Map([['0,0',{...position,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0'],
    inventory:{version:1,entries:[...fullPack,{id:entry,holder:home,name:'Private Kit',quantity,gear},
      {id:privateEntry,holder:privateStore,name:'Other kit',quantity:1,gear:{width:1,stack:1}}],receipts:[]},
    expedition:{profiles:[],assets:[],stores:[{id:home,owner:hero,name:'Home',home:true},
      {id:second,owner:hero,name:'Other stash'},{id:privateStore,owner:other,name:'Private'}]},
    roster:{version:1,passengerSlots:10,cargo:[],receipts:[],members:[],vehicles:[],pets:[
      {id:donkey,heroId:hero,type:'donkey',label:'Donkey',stamina:5,...(stabled&&{stashId:home})},
      {id:otherPet,heroId:other,type:'donkey',label:'Other donkey',stamina:5}]}
  };
  const submit=(before,partial,actor=person)=>nextRoom(before,{kind:'roster-transfer-stash-cargo',
    entryId:entry,petId:donkey,stashId:home,quantity,requestId:uid(),revision:before.state.revision,direction:'load',...partial},false,options(actor));
  const project=(before,actor=person)=>roomHeroView(before,'c'.repeat(64),options(actor).digestMap,true);
  return {room,submit,project,options,uid,person,stranger,hero,other,home,second,privateStore,donkey,otherPet,entry,privateEntry};
}

test('stash to full-pack hero’s donkey to second stash is atomic and keeps the entire stock ID',async()=>{
  const {room,submit,project,person,stranger,hero,second,donkey,entry,uid}=fixture();
  const requestId=uid();
  const loaded=await submit(room,{requestId});
  assert.ok(loaded);
  assert.equal(loaded.heroCards,room.heroCards,'ten occupied backpack positions were not touched');
  assert.equal(loaded.inventory.entries.find(x=>x.id===entry).holder,hero);
  assert.equal(crowCarriedInventory(loaded.inventory,loaded.roster).entries.find(x=>x.id===entry).quantity,0);
  assert.equal((await project(loaded,person)).roster.petSheets[0].cargoLoads[0].id,entry);
  assert.equal((await project(loaded,stranger)).roster.petSheets[0].cargoLoads.length,0);
  assert.equal(await submit(loaded,{requestId,revision:0}),loaded);
  assert.equal(await submit(loaded,{requestId,revision:0,quantity:1}),null);
  const stores=loaded.expedition.stores;
  const restored={...loaded,inventory:readStoredInventory(JSON.parse(JSON.stringify(loaded.inventory)),[...loaded.heroCards,...stores]),
    roster:readStoredRoster(JSON.parse(JSON.stringify(loaded.roster)),loaded.heroCards)};
  const unloadRequest=uid();
  const unloaded=await submit(restored,{direction:'unload',stashId:second,requestId:unloadRequest});
  assert.ok(unloaded);
  assert.deepEqual(unloaded.inventory.entries.filter(x=>x.id===entry).map(({holder,quantity})=>({holder,quantity})),
    [{holder:second,quantity:3}]);
  assert.ok(!unloaded.roster.cargo.some(load=>load.petId===donkey));
  assert.equal(unloaded.heroCards,room.heroCards);
  assert.equal(await submit(unloaded,{direction:'unload',stashId:second,requestId:unloadRequest,revision:1}),unloaded);
});

test('direct cargo rejects unavailable stock, capacity, and cross-player locations without writes',async()=>{
  const {room,submit,person,stranger,privateStore,otherPet,privateEntry}=fixture({quantity:10,gear:{width:6,stack:2}});
  const baseline=JSON.stringify(room);
  assert.equal(await submit(room,{quantity:11}),null);
  assert.equal(await submit(room,{quantity:3}),null,'two six-slot stacks cannot fit a ten-slot donkey');
  assert.equal(await submit(room,{quantity:2},stranger),null);
  assert.equal(await submit(room,{quantity:1,petId:otherPet},person),null);
  assert.equal(await submit(room,{quantity:1,stashId:privateStore,entryId:privateEntry}),null);
  assert.equal(await submit(room,{quantity:1,stackSize:100}),null,'only canonical gear controls capacity');
  assert.equal(JSON.stringify(room),baseline);
  const loaded=await submit(room,{quantity:2});
  const cargoId=loaded.roster.cargo[0].entryId;
  assert.equal(await submit(loaded,{direction:'unload',quantity:1,stashId:privateStore,entryId:cargoId}),null);
  assert.equal(await submit(loaded,{direction:'unload',quantity:3,entryId:cargoId}),null);
  assert.equal(await submit(loaded,{direction:'unload',quantity:1,entryId:cargoId},stranger),null);
});

test('stabled donkey can merge its stash stack or unload part to a different stash',async()=>{
  const {room,submit,project,entry,second,home,uid}=fixture({stabled:true,quantity:5});
  const first=await submit(room,{quantity:2});
  const secondLoad=await submit(first,{quantity:2});
  assert.equal(secondLoad.roster.cargo[0].quantity,4);
  assert.equal(secondLoad.roster.cargo[0].entryId,entry);
  assert.equal(crowCarriedInventory(secondLoad.inventory,secondLoad.roster).entries.find(x=>x.id===entry).quantity,1);
  const split=uid();
  const partial=await submit(secondLoad,{direction:'unload',quantity:2,stashId:second,requestId:split});
  assert.equal(partial.inventory.entries.find(x=>x.id===split).holder,second);
  assert.equal(partial.inventory.entries.find(x=>x.id===split).quantity,2);
  assert.equal(partial.roster.cargo[0].quantity,2);
  assert.equal((await project(partial)).roster.petSheets[0].cargoLoads[0].quantity,2);
  const back=await submit(partial,{direction:'unload',quantity:2,stashId:home});
  assert.equal(back.roster.cargo.length,0);
  assert.equal(back.inventory.entries.find(x=>x.id===entry).quantity,3);
  assert.equal(back.inventory.entries.find(x=>x.id===split).quantity,2);
});

test('already supported stash to stash transfer keeps stock identity and authorization',async()=>{
  const {room,options,person,stranger,entry,second,privateStore,uid}=fixture();
  const action={kind:'inventory-transfer',revision:0,entryId:entry,holder:second,quantity:3,requestId:uid()};
  const next=await nextRoom(room,action,false,options(person));
  assert.equal(next.inventory.entries.find(x=>x.id===entry).holder,second);
  assert.equal(await nextRoom(room,action,false,options(stranger)),null);
  assert.equal(await nextRoom(room,{...action,holder:privateStore},false,options(person)),null);
});

test('two stabled animals split only unreserved units, not each other’s allocation',async()=>{
  const {room,submit,entry,hero,home,uid}=fixture({stabled:true,quantity:5});
  const another=uid();
  room.roster.pets.push({id:another,heroId:hero,type:'donkey',label:'Second donkey',stamina:5,stashId:home});
  const one=await submit(room,{quantity:2});
  const newPart=uid();
  const two=await submit(one,{petId:another,quantity:3,requestId:newPart});
  assert.deepEqual(two.roster.cargo.map(({entryId,quantity})=>({entryId,quantity})),
    [{entryId:entry,quantity:2},{entryId:newPart,quantity:3}]);
  assert.equal(two.inventory.entries.find(x=>x.id===entry).quantity,2);
  assert.equal(two.inventory.entries.find(x=>x.id===newPart).quantity,3);
  assert.ok(crowCarriedInventory(two.inventory,two.roster).entries.filter(x=>x.holder===home).every(x=>x.quantity===0));
  assert.equal(await submit(two,{petId:another,quantity:1,entryId:entry}),null);
});

test('loaded donkey goes to a stash and back with its stock and identity',async()=>{
  const {room,submit,project,options,person,stranger,entry,donkey,hero,second,privateStore,uid}=fixture();
  const loaded=await submit(room,{});
  const move={kind:'expedition',op:'move',asset:donkey,holder:second,requestId:uid(),revision:loaded.state.revision};
  const moved=await nextRoom(loaded,move,false,options(person));
  assert.ok(moved);
  assert.equal(moved.roster.pets[0].stashId,second);
  assert.equal(moved.inventory.entries.find(x=>x.id===entry).holder,second);
  assert.equal(moved.roster.cargo[0].entryId,entry);
  assert.equal((await project(moved)).roster.petSheets[0].moveLocked,undefined);
  assert.equal((await project(moved,stranger)).roster.petSheets[0].cargoLoads.length,0);
  assert.equal(await nextRoom(moved,move,false,options(person)),moved);
  assert.equal(await nextRoom(moved,{...move,holder:hero},false,options(person)),null);
  const resumed=await nextRoom(moved,{...move,holder:hero,requestId:uid(),revision:moved.state.revision},false,options(person));
  assert.ok(resumed);
  assert.equal(resumed.inventory.entries.find(x=>x.id===entry).holder,hero);
  assert.equal(resumed.roster.cargo[0].entryId,entry);
  assert.equal(await nextRoom(loaded,{...move,holder:privateStore},false,options(person)),null);
});

test('direct pet-to-pet cargo transfers conserve stock and support partial stacks, capacity, and replay',async()=>{
  const {room,submit,options,person,stranger,entry,donkey,hero,second,uid}=fixture({quantity:5});
  const destination=uid();
  room.roster.pets.push({id:destination,heroId:hero,type:'donkey',label:'Stabled donkey',stamina:5,stashId:second});
  const loaded=await submit(room,{});
  const payload={kind:'roster-transfer-pet-cargo',entryId:entry,fromPetId:donkey,petId:destination,
    quantity:3,requestId:uid(),revision:loaded.state.revision};
  const partial=await nextRoom(loaded,payload,false,options(person));
  assert.ok(partial);
  assert.equal(partial.inventory.entries.find(x=>x.id===entry).quantity,2);
  assert.equal(partial.inventory.entries.find(x=>x.id===payload.requestId).holder,second);
  assert.deepEqual(partial.roster.cargo.map(({entryId,quantity,petId})=>({entryId,quantity,petId})),[
    {entryId:entry,quantity:2,petId:donkey},{entryId:payload.requestId,quantity:3,petId:destination}]);
  assert.equal(await nextRoom(partial,payload,false,options(person)),partial);
  assert.equal(await nextRoom(partial,{...payload,quantity:1},false,options(person)),null);
  assert.equal(await nextRoom(loaded,payload,false,options(stranger)),null);
  const remainder={...payload,quantity:2,requestId:uid(),revision:partial.state.revision};
  const full=await nextRoom(partial,remainder,false,options(person));
  assert.ok(full);
  assert.equal(full.inventory.entries.find(x=>x.id===entry).holder,second);
  assert.equal(full.roster.cargo.find(x=>x.entryId===entry).petId,destination);
  assert.equal(full.heroCards,room.heroCards);
});

test('moving an animal leaves the rest of a split stack and its backpack anchor behind',async()=>{
  const {room,options,person,entry,donkey,hero,second,uid}=fixture({quantity:4,gear:{width:1,stack:4}});
  const old=room.heroCards[0].crow.slotEntry1;
  room.inventory.entries=room.inventory.entries.filter(item=>item.id!==old);
  room.inventory.entries.find(item=>item.id===entry).holder=hero;
  room.heroCards[0].crow.slotEntry1=entry;
  const load={kind:'roster-set-cargo',entryId:entry,petId:donkey,quantity:2,
    stackSize:4,slotsPerStack:1,requestId:uid(),revision:0};
  const loaded=await nextRoom(room,load,false,options(person));
  const move={kind:'expedition',op:'move',asset:donkey,holder:second,requestId:uid(),revision:1};
  const moved=await nextRoom(loaded,move,false,options(person));
  assert.equal(moved.heroCards[0].crow.slotEntry1,entry);
  assert.equal(moved.inventory.entries.find(item=>item.id===entry).quantity,2);
  const cargo=moved.roster.cargo[0];
  assert.notEqual(cargo.entryId,entry);
  assert.equal(moved.inventory.entries.find(item=>item.id===cargo.entryId).holder,second);
  assert.equal(moved.inventory.entries.find(item=>item.id===cargo.entryId).quantity,2);
  assert.equal(await nextRoom(moved,move,false,options(person)),moved);
});

test('full destination refuses a pet-to-pet move without lowering source cargo',async()=>{
  const {room,submit,options,person,entry,donkey,hero,second,uid}=fixture();
  const destination=uid(), already=uid();
  room.roster.pets.push({id:destination,heroId:hero,type:'donkey',label:'Stabled donkey',stamina:5,stashId:second});
  room.inventory.entries.push({id:already,holder:second,name:'Full load',quantity:1,gear:{width:10,stack:1}});
  room.roster.cargo.push({entryId:already,petId:destination,quantity:1,stackSize:1,slotsPerStack:10});
  const loaded=await submit(room,{});
  const snapshot=JSON.stringify(loaded);
  assert.equal(await nextRoom(loaded,{kind:'roster-transfer-pet-cargo',entryId:entry,fromPetId:donkey,petId:destination,
    quantity:3,requestId:uid(),revision:loaded.state.revision},false,options(person)),null);
  assert.equal(JSON.stringify(loaded),snapshot);
});
