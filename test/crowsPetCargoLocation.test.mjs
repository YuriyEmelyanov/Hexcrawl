import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {crowCarriedInventory} from '../scripts/vtt-preview/inventory.mjs';

test('a guest manages elephant cargo in the same accessible stash only',async()=>{
  const uid=()=>crypto.randomUUID();
  const person={id:uid(),name:'Owner',digest:'a'.repeat(64)}, stranger={id:uid(),name:'Other',digest:'b'.repeat(64)};
  const hero=uid(), other=uid(), home=uid(), second=uid(), elephant=uid(), entry=uid(), remote=uid();
  const options=actor=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>actor.digest});
  const project=(room,actor)=>roomHeroView(room,'c'.repeat(64),options(actor).digestMap,true);
  const position={q:0,r:0};
  const room={
    state:{position,mapMode:'crows',revision:0},
    heroCards:[{id:hero,revision:0,name:'Crow',description:'',crow:{edition:'PT3',version:1}},
      {id:other,revision:0,name:'Other',description:''}],
    heroAccess:{revision:1,players:[person,stranger],assignments:{[hero]:person.id,[other]:stranger.id}},
    cells:new Map([['0,0',{...position,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0'],
    inventory:{entries:[{id:entry,holder:home,name:'Private Kit',quantity:3,gear:{width:2,stack:2}},
      {id:remote,holder:second,name:'Another Kit',quantity:2,gear:{width:2,stack:2}}],receipts:[]},
    expedition:{profiles:[],assets:[],stores:[{id:home,owner:hero,name:'Home',home:true},{id:second,owner:hero,name:'Other stash'}]},
    roster:{version:1,passengerSlots:10,cargo:[],receipts:[],members:[],vehicles:[],pets:[{id:elephant,heroId:hero,type:'elephant',label:'Elephant',stamina:1,stashId:home}]}
  };
  const submit=(before,partial,actor=person)=>nextRoom(before,{kind:'roster-set-cargo',entryId:entry,requestId:uid(),revision:before.state.revision,...partial},false,options(actor));
  const load={petId:elephant,quantity:3,stackSize:2,slotsPerStack:2};
  assert.equal(await submit(room,load,stranger),null);
  assert.equal(await submit(room,{...load,entryId:remote,quantity:2}),null);
  assert.equal(await submit(room,{...load,slotsPerStack:1}),null);
  const loaded=await submit(room,load);
  assert.ok(loaded);
  assert.equal(crowCarriedInventory(loaded.inventory,loaded.roster).entries.find(x=>x.id===entry).quantity,0);
  const view=(await project(loaded,person)).roster.petSheets[0];
  assert.equal(view.cargoCapacity,25);
  assert.equal(view.cargoUsed,4);
  assert.deepEqual(view.cargoLoads,[{id:entry,name:'Private Kit',quantity:3}]);
  const foreign=await project(loaded,stranger);
  assert.deepEqual(foreign.roster.petSheets,[]);
  assert.ok(!JSON.stringify(foreign).includes('Private Kit'));
  assert.equal(await submit(loaded,{vehicleId:null},stranger),null);
  const unloaded=await submit(loaded,{vehicleId:null});
  assert.ok(unloaded);
  assert.deepEqual(unloaded.inventory.entries[0],room.inventory.entries[0]);
  assert.equal(crowCarriedInventory(unloaded.inventory,unloaded.roster).entries[0].quantity,3);
  assert.equal(unloaded.roster.cargo.length,0);
});
