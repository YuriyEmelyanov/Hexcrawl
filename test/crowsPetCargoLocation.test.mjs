import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {crowCarriedInventory} from '../scripts/vtt-preview/inventory.mjs';
import {emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';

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
  assert.deepEqual(view.cargoLoads,[{id:entry,name:'Private Kit',quantity:3,gear:{width:2,stack:2}}]);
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

test('drop from a pet returns one stock row atomically into the exact allowed backpack position',async()=>{
  const uid=()=>crypto.randomUUID(),hero=uid(),donkey=uid(),entry=uid(),block=uid();
  const person={id:uid(),name:'Owner',digest:'a'.repeat(64)},stranger={id:uid(),name:'Other',digest:'b'.repeat(64)};
  const room={
    state:{mapMode:'crows',revision:0},
    heroCards:[{id:hero,revision:0,name:'Crow',description:'',crow:{edition:'PT3',version:1,slotEntry2:block}}],
    heroAccess:{revision:1,players:[person,stranger],assignments:{[hero]:person.id}},
    inventory:{entries:[{id:entry,holder:hero,name:'Long Kit',quantity:1,gear:{width:2,stack:1}},
      {id:block,holder:hero,name:'Block',quantity:1}],receipts:[]},
    roster:{version:1,passengerSlots:10,cargo:[{entryId:entry,petId:donkey,quantity:1,stackSize:1,slotsPerStack:2}],
      receipts:[],members:[],vehicles:[],pets:[{id:donkey,heroId:hero,type:'elephant',label:'Donkey',stamina:1}]}
  };
  const submit=(before,partial,actor=person)=>nextRoom(before,{kind:'roster-set-cargo',entryId:entry,requestId:uid(),revision:0,vehicleId:null,...partial},false,
    {sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>actor.digest});
  assert.equal(await submit(room,{place:'pack:1'}),null,'overlapping requested footprint is rejected without unloading');
  assert.equal(await submit(room,{place:'pack:10'}),null,'out-of-range footprint is rejected');
  assert.equal(await submit(room,{place:'pack:5'},stranger),null,'foreign guest cannot unload or write a position');
  const requestId=uid();
  const next=await submit(room,{place:'pack:5',requestId});
  assert.ok(next);
  assert.equal(next.roster.cargo.length,0);
  assert.equal(next.heroCards[0].crow.slotEntry5,entry);
  assert.equal(next.heroCards[0].crow.slotEntry2,block);
  assert.deepEqual(next.inventory.entries,room.inventory.entries);
  assert.equal(await submit(next,{place:'pack:5',requestId}),next,'retry returns the original accepted room');
  assert.equal(await submit(next,{place:'pack:6',requestId}),null,'request cannot be rewritten to another location');
});

test('vehicle cargo load, repack and unload cannot teleport stock between party and base',async()=>{
  const uid=()=>crypto.randomUUID();
  const person={id:uid(),name:'Owner',digest:'a'.repeat(64)}, stranger={id:uid(),name:'Other',digest:'b'.repeat(64)};
  const hero=uid(), other=uid(), vehicle=uid(), pet=uid(), entry=uid(), home=uid(), remoteItem=uid();
  const options=actor=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>actor.digest});
  const position={q:0,r:0},away={id:hero,away:true,pace:5,load:0,limit:10,color:'#ff947b'};
  const room={
    state:{position,mapMode:'crows',revision:0},
    heroCards:[{id:hero,revision:0,name:'Crow',description:'',crow:{edition:'PT3',version:1,slotEntry1:entry}},
      {id:other,revision:0,name:'Other',description:'',crow:{edition:'PT3',version:1}}],
    heroAccess:{revision:1,players:[person,stranger],assignments:{[hero]:person.id,[other]:stranger.id}},
    cells:new Map([['0,0',{...position,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0'],
    inventory:{version:1,entries:[{id:entry,holder:hero,name:'Rope',quantity:1,gear:{width:1,stack:1}},
      {id:remoteItem,holder:home,name:'Spare rope',quantity:1,gear:{width:1,stack:1}}],receipts:[]},
    expedition:{...emptyExpedition(),profiles:[away],assets:[],stores:[{id:home,owner:hero,name:'Home',home:true,location:{q:4,r:4}}]},
    roster:{version:1,passengerSlots:10,cargo:[],receipts:[],members:[],vehicles:[{id:vehicle,type:'canoe',label:'',ownerId:other,cargoSlots:0}],
      pets:[{id:pet,heroId:hero,type:'elephant',label:'Elephant',stamina:25}]}
  };
  const submit=(before,partial,actor=person,master=false)=>nextRoom(before,{kind:'roster-set-cargo',entryId:entry,requestId:uid(),revision:before.state.revision,...partial},master,options(actor));
  const load={vehicleId:vehicle,quantity:1,stackSize:1,slotsPerStack:1};
  const project=(before,actor)=>roomHeroView(before,'c'.repeat(64),options(actor).digestMap,true);
  const ownActiveView=await project(room,stranger);
  assert.ok(ownActiveView.roster.vehicles.some(v=>v.id===vehicle));
  assert.ok(ownActiveView.expedition.assets.some(v=>v.id===vehicle));
  const otherAway={...room,expedition:{...room.expedition,profiles:[away,{...away,id:other}]}};
  const foreignAwayView=await project(otherAway,person);
  assert.ok(!foreignAwayView.roster.vehicles.some(v=>v.id===vehicle));
  assert.ok(!foreignAwayView.expedition.assets.some(v=>v.id===vehicle),'foreign away vehicle leaves no synthetic asset identity');
  const ownerAwayView=await project(otherAway,stranger);
  assert.ok(ownerAwayView.roster.vehicles.some(v=>v.id===vehicle));
  assert.ok(ownerAwayView.expedition.assets.some(v=>v.id===vehicle),'owner retains own base transport');
  const parked={...room,roster:{...room.roster,vehicles:[{...room.roster.vehicles[0],stashId:home}]}};
  const foreignParkedView=await project(parked,person);
  assert.ok(!foreignParkedView.roster.vehicles.some(v=>v.id===vehicle));
  assert.ok(!foreignParkedView.expedition.assets.some(v=>v.id===vehicle),'foreign parked vehicle stays private in stash projection');
  const before=JSON.stringify(room);
  assert.equal(await submit(room,load),null,'base guest cannot load own item onto active foreign vehicle');
  assert.equal(await submit(room,load,person,true),null,'GM cannot silently move remotely either');
  assert.equal(await submit(room,{...load,entryId:remoteItem},person,true),null,'remote stash cannot load active carrier');
  assert.equal(JSON.stringify(room),before,'rejected actions leave stock and roster untouched');
  const petLoaded=await submit(room,{petId:pet,quantity:1,stackSize:1,slotsPerStack:1});
  assert.ok(petLoaded,'hero can manage own base pet');
  assert.equal(await submit(petLoaded,load),null,'base pet cannot teleport existing cargo into party vehicle');
  const petUnloaded=await submit(petLoaded,{vehicleId:null});
  assert.ok(petUnloaded,'hero can unload own base pet');
  const joined={...room,expedition:{...room.expedition,profiles:[{...away,away:false}]}};
  const loaded=await submit(joined,load);
  assert.ok(loaded,'co-located controlled holder can load another hero’s active vehicle');
  assert.equal(await submit(loaded,{vehicleId:null},stranger),null,'foreign guest cannot unload private cargo');
  // A legacy shared vehicle stays with the party even when a cargo holder
  // goes home. It must not strand their goods in an unreachable carrier.
  const shared={...joined,roster:{...joined.roster,vehicles:[{id:vehicle,type:'canoe',label:'',cargoSlots:0}]}};
  const sharedLoaded=await submit(shared,load);
  assert.ok(sharedLoaded);
  const attendance=(before,id,away,master=true,actor=person)=>nextRoom(before,{kind:'expedition',op:'hero',hero:id,fields:{away},revision:before.state.revision},master,options(actor));
  assert.equal(await attendance(sharedLoaded,hero,true),null,'GM cannot separate shared-vehicle cargo from its holder');
  assert.equal(await attendance(sharedLoaded,hero,true,false),null,'owner cannot strand their own cargo');
  const unrelatedLeft=await attendance(sharedLoaded,other,true);
  assert.ok(unrelatedLeft,'unrelated character can leave');
  const sharedUnloaded=await submit(sharedLoaded,{vehicleId:null});
  const sharedLeft=await attendance(sharedUnloaded,hero,true);
  assert.ok(sharedLeft,'unload permits departure');
  assert.equal(sharedLeft.roster.cargo.length,0);
  assert.deepEqual(sharedLeft.inventory.entries,shared.inventory.entries);
  // A prior inconsistent save remains recoverable by returning the holder.
  const stranded={...sharedLoaded,expedition:{...sharedLoaded.expedition,profiles:[away]}};
  const recovered=await attendance(stranded,hero,false);
  assert.ok(recovered);
  assert.ok(await submit(recovered,{vehicleId:null}));
  const left={...loaded,expedition:{...loaded.expedition,profiles:[away]}};
  assert.equal(await submit(left,{vehicleId:null}),null,'existing invalid legacy allocation cannot unload across locations');
  assert.equal(await submit(left,load,person,true),null,'GM cannot repack existing remote allocation');
  const unloaded=await submit(loaded,{vehicleId:null});
  assert.ok(unloaded,'co-located holder can unload');
  assert.equal(unloaded.roster.cargo.length,0);
  assert.deepEqual(unloaded.inventory.entries,room.inventory.entries);
  const ownAtBase={...room,roster:{...room.roster,vehicles:[{...room.roster.vehicles[0],ownerId:hero}]}};
  const baseLoaded=await submit(ownAtBase,load);
  assert.ok(baseLoaded,'own vehicle accompanies its owner at base');
  assert.equal((await project(baseLoaded,person)).roster.vehicles[0].atBase,true);
  assert.equal(await submit(baseLoaded,{vehicleId:null},stranger),null,'other player cannot unload owner base vehicle');
  const baseUnloaded=await submit(baseLoaded,{vehicleId:null});
  assert.ok(baseUnloaded,'co-located owner unloads base vehicle');assert.equal(baseUnloaded.roster.cargo.length,0);
  assert.deepEqual(baseUnloaded.inventory.entries,ownAtBase.inventory.entries);
});

test('pet cargo and attendance cannot separate a stock holder from another hero’s pet',async()=>{
  const uid=()=>crypto.randomUUID(), a=uid(),b=uid(),c=uid(), pet=uid(), entry=uid();
  const person={id:uid(),name:'A',digest:'a'.repeat(64)},stranger={id:uid(),name:'B',digest:'b'.repeat(64)};
  const options=actor=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>actor.digest});
  const profile=(id,away=false)=>({id,away,pace:5,load:0,limit:10,color:'#ff947b'});
  const room={
    state:{position:{q:0,r:0},mapMode:'crows',revision:0},
    heroCards:[a,b,c].map((id,i)=>({id,revision:0,name:'Hero '+i,description:'',crow:{edition:'PT3',version:1,...(id===a&&{slotEntry1:entry})}})),
    heroAccess:{revision:1,players:[person,stranger],assignments:{[a]:person.id,[b]:stranger.id}},
    cells:new Map([['0,0',{q:0,r:0,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0'],
    inventory:{version:1,entries:[{id:entry,holder:a,name:'Rope',quantity:1,gear:{width:1,stack:1}}],receipts:[]},
    expedition:{...emptyExpedition(),profiles:[profile(a),profile(b),profile(c)]},
    roster:{version:1,passengerSlots:10,cargo:[],receipts:[],members:[],vehicles:[],pets:[{id:pet,heroId:b,type:'elephant',label:'Elephant',stamina:25}]}
  };
  const submit=(before,partial,master=true,actor=person)=>nextRoom(before,{kind:'roster-set-cargo',entryId:entry,requestId:uid(),revision:before.state.revision,...partial},master,options(actor));
  const attendance=(before,id,away,master=true,actor=person)=>nextRoom(before,{kind:'expedition',op:'hero',hero:id,fields:{away},revision:before.state.revision},master,options(actor));
  const load={petId:pet,quantity:1,stackSize:1,slotsPerStack:1};
  const loaded=await submit(room,load);
  assert.ok(loaded,'GM can load co-located hero stock onto another owner’s pet');
  assert.equal(await attendance(loaded,a,true),null,'GM cannot separate stock holder from loaded pet');
  assert.equal(await attendance(loaded,b,true),null,'GM cannot separate pet owner from stock holder');
  assert.equal(await attendance(loaded,a,true,false,person),null,'stock holder cannot strand cargo');
  assert.equal(await attendance(loaded,b,true,false,stranger),null,'pet owner cannot strand cargo');
  assert.ok(await attendance(loaded,c,true),'unrelated member can leave');
  const unloaded=await submit(loaded,{vehicleId:null});
  assert.ok(unloaded);
  assert.ok(await attendance(unloaded,a,true));
  assert.ok(await attendance(unloaded,b,true));
  assert.deepEqual(unloaded.inventory.entries,room.inventory.entries);
  const oldStranded={...loaded,expedition:{...loaded.expedition,profiles:[profile(a,true),profile(b),profile(c)]}};
  assert.ok(await attendance(oldStranded,c,true),'legacy allocation must not block unrelated attendance');
  const recovered=await attendance(oldStranded,a,false);
  assert.ok(recovered,'legacy return restores co-location');
  assert.ok(await submit(recovered,{vehicleId:null}));
  const ownPetRoom={...room,roster:{...room.roster,pets:[{...room.roster.pets[0],heroId:a}]}};
  const ownPetLoaded=await submit(ownPetRoom,load);
  assert.ok(ownPetLoaded);
  const ownPetAtBase=await attendance(ownPetLoaded,a,true);
  assert.ok(ownPetAtBase,'own stock stays with own carried pet');
  assert.ok(await submit(ownPetAtBase,{vehicleId:null}));
});
