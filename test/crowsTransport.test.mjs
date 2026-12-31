import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getCrowOpponent} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';
import {crowsVehicleCatalog,crowsPetCatalog,crowsPetCanRide,crowsPetProfileId,crowsVehicleSpeed,crowsWalkingSpeed,passengerCapacity} from '../src/crowsTransport.ts';
import {applyRosterAction,battlePetMountCapacity,crowTravelProjection,readStoredRoster,rosterView} from '../scripts/vtt-preview/roster.mjs';

test('PT3 catalog and campaign slots keep the last seat exact for all six vehicles',()=>{
  const counts = Object.values(crowsVehicleCatalog).map(vehicle => vehicle.slots);
  assert.deepEqual(counts,[250,725,1500,20,30,500]);
  for (const slots of counts) {
    assert.equal(passengerCapacity(slots,slots-10,10).places,1);
    assert.equal(passengerCapacity(slots,slots-9,10).places,0);
  }
  assert.equal(passengerCapacity(30,undefined,10),undefined);
  assert.equal(passengerCapacity(30,31,10).cargoFits,false);
  assert.equal(passengerCapacity(30,0,0),undefined);
  assert.equal(crowsVehicleSpeed('rowboat',[]),5);
  assert.equal(crowsVehicleSpeed('wagon',[{size:'Large',speed:5}]),undefined);
  assert.equal(crowsVehicleSpeed('wagon',[{size:'Large',speed:5},{size:'Large',speed:0}]),0);
  assert.equal(crowsVehicleSpeed('wagon',[{size:'Huge',speed:6}]),6);
});

test('walking speed is unknown without a profile and reflects occupied wound slots only',()=>{
  assert.equal(crowsWalkingSpeed(undefined),undefined);
  assert.equal(crowsWalkingSpeed({}),undefined);
  assert.equal(crowsWalkingSpeed({speed:0,slotEntry2:'owned',wound2:1}),0);
  assert.equal(crowsWalkingSpeed({speed:5,slotEntry2:'owned',wound2:1,wound3:2,slotEntry4:'spare'}),4);
});

test('one last seat, replay, permissions and saved state keep the accepted roster',()=>{
  const heroes = [{id:'first'},{id:'second'},{id:'third'}];
  const actor = crypto.randomUUID();
  const vehicleId = crypto.randomUUID();
  const apply = (roster, action, settings = {}) => applyRosterAction(roster,
    {requestId:crypto.randomUUID(),revision:0,...action},settings.actor ?? 'master',heroes,
    settings.canManage ?? (()=>true),0);
  const added = apply(undefined,{kind:'roster-add-vehicle',requestId:vehicleId,vehicleType:'rowboat'});
  const prepared = apply(added,{kind:'roster-set-member',heroId:'first',mode:'foot'});
  const roster = readStoredRoster({...prepared,vehicles:[{...prepared.vehicles[0],cargoSlots:20}]},heroes);
  const requestId = crypto.randomUUID();
  const occupy = {kind:'roster-set-member',heroId:'first',mode:'passenger',vehicleId,requestId};
  const seated = apply(roster,occupy,{actor});
  assert.equal(apply(seated,occupy,{actor}),seated);
  assert.equal(apply(seated,occupy,{actor,canManage:()=>false}),null);
  assert.equal(apply(seated,{...occupy,heroId:'second',requestId:crypto.randomUUID()}),null);
  assert.equal(apply(seated,{kind:'roster-set-passenger-slots',passengerSlots:11}),null);
  const driver = {kind:'roster-set-member',heroId:'second',mode:'driver',vehicleId};
  const withDriver = apply(seated,driver);
  assert.equal(apply(withDriver,{...driver,heroId:'third'}),null);
  assert.equal(rosterView(withDriver,[heroes[2]]).members.length,0);
  assert.equal(rosterView(withDriver,[heroes[2]]).vehicles[0].cargoSlots,undefined);
  assert.deepEqual(readStoredRoster(JSON.parse(JSON.stringify(withDriver)),heroes),withDriver);
  assert.equal(readStoredRoster({...withDriver,passengerSlots:undefined},heroes).passengerSlots,10);
  assert.equal(readStoredRoster({...withDriver,vehicles:[]},heroes).members[0].mode,'unassigned');
});

test('cargo counts live stock once and rejects overloading without moving a passenger',()=>{
  const cards=[{id:'mira'},{id:'ren'}];
  const entryId=crypto.randomUUID();
  const inventory={entries:[{id:entryId,holder:'mira',name:'Rations',quantity:6}]};
  const canoe=crypto.randomUUID(), second=crypto.randomUUID();
  const apply=(roster,cmd,{actor='master',canManage=()=>true,stock=inventory}={})=>
    applyRosterAction(roster,{requestId:crypto.randomUUID(),revision:0,...cmd},actor,cards,canManage,0,stock);
  const empty=apply(undefined,{kind:'roster-add-vehicle',requestId:canoe,vehicleType:'canoe'});
  const vehicles=apply(empty,{kind:'roster-add-vehicle',requestId:second,vehicleType:'canoe'});
  const occupied=apply(vehicles,{kind:'roster-set-member',heroId:'mira',mode:'passenger',vehicleId:canoe});
  const cargo={kind:'roster-set-cargo',entryId,vehicleId:canoe,quantity:6,stackSize:2,slotsPerStack:3};
  assert.equal(apply(occupied,{...cargo,slotsPerStack:4}),null);
  assert.equal(apply(occupied,cargo,{actor:crypto.randomUUID(),canManage:id=>id==='ren'}),null);
  const loaded=apply(occupied,cargo);
  assert.equal(rosterView(loaded,cards,true,inventory).vehicles[0].cargoSlots,9);
  assert.equal(rosterView(loaded,[cards[1]],false,inventory).cargo.length,0);
  assert.equal(rosterView(loaded,[cards[1]],false,inventory).vehicles[0].freeSeats,0);
  assert.equal(apply(loaded,{kind:'roster-set-member',heroId:'ren',mode:'passenger',vehicleId:canoe}),null);
  const reduced={entries:[{...inventory.entries[0],quantity:2}]};
  assert.equal(rosterView(loaded,cards,true,reduced).vehicles[0].cargoSlots,3);
  const moved=apply(loaded,{...cargo,vehicleId:second});
  const totals=rosterView(moved,cards,true,inventory).vehicles.map(row=>row.cargoSlots);
  assert.deepEqual(totals,[0,9]);
  assert.deepEqual(readStoredRoster(JSON.parse(JSON.stringify(moved)),cards),moved);
  const renamed=apply(moved,{kind:'roster-rename-vehicle',vehicleId:canoe,label:'North'});
  assert.equal(renamed.members[0].vehicleId,canoe);
  assert.equal(renamed.vehicles[0].label,'North');
  const removed=apply(renamed,{kind:'roster-remove-vehicle',vehicleId:canoe});
  assert.deepEqual(removed.members,[{heroId:'mira',mode:'unassigned'}]);
  assert.equal(removed.vehicles[0].id,second);
  assert.equal(rosterView(removed,cards,true,inventory).vehicles[0].cargoSlots,9);
});

test('a restored overload blocks increases and new seats until the crew unloads',()=>{
  const cards=[{id:'mira'},{id:'ren'},{id:'iva'}];
  const vehicleId=crypto.randomUUID(), entryId=crypto.randomUUID();
  const inventory={entries:[{id:entryId,holder:'mira',name:'Rations',quantity:6}]};
  const action=(kind,data)=>({kind,requestId:crypto.randomUUID(),revision:0,...data});
  const apply=(roster,cmd)=>applyRosterAction(roster,cmd,'master',cards,()=>true,0,inventory);
  const old=readStoredRoster({
    version:1,
    vehicles:[{id:vehicleId,type:'canoe',label:'',cargoSlots:0}],
    members:[{heroId:'mira',mode:'passenger',vehicleId}],
    cargo:[{entryId,vehicleId,quantity:6,stackSize:2,slotsPerStack:4}],
    receipts:[]
  },cards);
  const view=(roster,master=true)=>rosterView(roster,cards,master,inventory).vehicles[0];
  const cost=passengerSlots=>action('roster-set-passenger-slots',{passengerSlots});
  const board=(heroId,mode)=>action('roster-set-member',{heroId,vehicleId,mode});

  assert.equal(old.passengerSlots,10);
  assert.equal(view(old).overloadSlots,'2');
  assert.equal(view(old,false).overloaded,true);
  assert.equal(view(old,false).overloadSlots,undefined);
  assert.equal(apply(old,cost(11)),null);
  assert.equal(apply(old,board('ren','driver')),null);
  assert.equal(apply(old,board('iva','passenger')),null);
  assert.equal(apply(old,board('mira','driver')),null);
  const reduced=apply(old,cost(9));
  assert.equal(view(reduced).overloadSlots,'1');
  assert.equal(apply(reduced,cost(10)),null);
  const unloading=action('roster-set-cargo',{entryId,vehicleId,quantity:4,stackSize:2,slotsPerStack:4});
  const unloaded=apply(reduced,unloading);
  assert.equal(view(unloaded).cargoSlots,8);
  assert.equal(view(unloaded).overloaded,undefined);
  assert.deepEqual(unloaded.members,old.members);
  const drive=board('ren','driver');
  const withDriver=apply(unloaded,drive);
  assert.equal(view(withDriver).driverOccupied,true);
  assert.equal(apply(withDriver,drive),withDriver);
  assert.equal(apply(old,unloading).passengerSlots,10);
  assert.equal(old.receipts.length,0);
});

test('PT3 pets carry independent cargo, occupy one role and set land vehicle speed',()=>{
  const cards=[{id:'mira',crow:{speed:0}},{id:'ren'},{id:'other'}];
  const entryId=crypto.randomUUID();
  const inventory={entries:[{id:entryId,holder:'mira',name:'Rations',quantity:6}]};
  const wagon=crypto.randomUUID(), second=crypto.randomUUID();
  const horse=crypto.randomUUID(), ox=crypto.randomUUID(), elephant=crypto.randomUUID(), donkey=crypto.randomUUID();
  const actor=crypto.randomUUID();
  const apply=(roster,cmd,{author='master',allows=()=>true}={})=>
    applyRosterAction(roster,{requestId:crypto.randomUUID(),revision:0,...cmd},author,cards,allows,0,inventory);
  const own={author:actor,allows:id=>id==='mira'};
  let roster=apply(undefined,{kind:'roster-add-vehicle',requestId:wagon,vehicleType:'wagon'});
  roster=apply(roster,{kind:'roster-add-vehicle',requestId:second,vehicleType:'wagon'});
  const add=(id,petType,heroId='mira',actor=own)=>apply(roster,
    {kind:'roster-add-pet',requestId:id,petType,heroId,label:petType},actor);
  assert.equal(add(horse,'draft-horse','ren'),null);
  roster=add(horse,'draft-horse');
  roster=add(ox,'ox','ren',{});
  roster=add(elephant,'elephant');
  roster=add(donkey,'donkey');
  const view=(state,readers=cards,master=true)=>rosterView(state,readers,master,inventory);
  const mount=petId=>({kind:'roster-set-member',heroId:'mira',mode:'mount',petId});
  const harness=(petId,vehicleId)=>({kind:'roster-set-harness',petId,vehicleId});
  const loaded=(petId,quantity)=>({kind:'roster-set-cargo',entryId,petId,quantity,stackSize:1,slotsPerStack:1});
  assert.equal(apply(roster,mount(donkey),own),null);
  assert.equal(apply(roster,loaded(ox,1),own),null);
  roster=apply(roster,mount(horse),own);
  assert.equal(view(roster).pets.find(pet=>pet.id===horse).freeSlots,9);
  assert.equal(view(roster).members[0].speed,8);
  assert.equal(apply(roster,harness(horse,wagon)),null);
  roster=apply(roster,{kind:'roster-set-member',heroId:'mira',mode:'foot'},own);
  assert.equal(view(roster).members[0].speed,0);
  roster=apply(roster,loaded(horse,6),own);
  assert.equal(apply(roster,harness(horse,wagon)),null,'six cargo slots do not fit with a harness');
  roster=apply(roster,loaded(horse,4),own);
  roster=apply(roster,harness(horse,wagon));
  assert.equal(view(roster).vehicles[0].speed,undefined,'one Large animal does not pull a wagon');
  assert.equal(apply(roster,harness(horse,second)),null,'a second harness cannot steal the pet');
  roster=apply(roster,harness(ox,wagon));
  assert.equal(view(roster).vehicles[0].speed,5);
  assert.equal(view(roster).vehicles[0].cargoSlots,0,'pet cargo is separate from wagon cargo');
  assert.equal(view(roster).pets.find(pet=>pet.id===horse).freeSlots,1);
  assert.equal(view(roster).pets.find(pet=>pet.id===ox).freeSlots,10);
  assert.equal(apply(roster,loaded(horse,6),own),null);
  assert.equal(apply(roster,mount(horse),own),null);
  roster=apply(roster,harness(elephant,second));
  assert.equal(view(roster).vehicles[1].speed,5);
  assert.equal(view(roster).pets.find(pet=>pet.id===elephant).freeSlots,15);
  assert.equal(view(roster,[cards[2]],false).pets.length,0);
  assert.equal(view(roster,[cards[2]],false).cargo.length,0);
  const restored=readStoredRoster(JSON.parse(JSON.stringify(roster)),cards);
  assert.deepEqual(restored,roster);
  assert.equal(view(restored).vehicles[1].speed,5);
  const stopped=apply(restored,{kind:'roster-set-vehicle-stamina',vehicleId:second,stamina:0});
  assert.equal(view(stopped).vehicles[1].unavailable,true);
  assert.equal(view(stopped).vehicles[1].speed,undefined);
  assert.equal(apply(stopped,{kind:'roster-set-member',heroId:'mira',mode:'driver',vehicleId:second},own),null);
  const staleAddition=applyRosterAction(restored,{kind:'roster-add-pet',requestId:crypto.randomUUID(),
    revision:1,heroId:'mira',petType:'mule'},actor,cards,id=>id==='mira',2,inventory);
  assert.equal(staleAddition.pets.length,restored.pets.length+1);
  const unhitched=apply(restored,harness(horse,null));
  assert.equal(view(unhitched).pets.find(pet=>pet.id===horse).freeSlots,11);
  assert.equal(view(unhitched).vehicles[0].speed,undefined);
});

test('owned pet stats are editable in a stash but hidden from foreign hero and Party',()=>{
  const [owner,foreign,stash,pet,actor]=Array.from({length:5},()=>crypto.randomUUID());
  const cards=[{id:owner},{id:foreign}];
  const roster=readStoredRoster({version:1,passengerSlots:10,vehicles:[],members:[],cargo:[],receipts:[],
    pets:[{id:pet,heroId:owner,type:'donkey',label:'Private name',stamina:5,stashId:stash}]},cards);
  const action={kind:'roster-set-pet-stamina',petId:pet,stamina:3,revision:0,requestId:crypto.randomUUID()};
  assert.equal(applyRosterAction(roster,action,actor,cards,id=>id===foreign,0),null);
  const updated=applyRosterAction(roster,action,actor,cards,id=>id===owner,0);
  const ownerView=rosterView(updated,[cards[0]],false,undefined,[{id:stash}]);
  assert.equal(ownerView.pets.length,0);
  assert.equal(ownerView.petSheets[0].stamina,3);
  assert.equal(ownerView.petSheets[0].stashId,stash);
  assert.deepEqual(rosterView(updated,[cards[0]]).petSheets,[],'remote stash does not project the stored pet');
  assert.deepEqual(rosterView(updated,[cards[1]]).petSheets,[]);
});


test('ordinary Crows pets use existing animal profiles and cannot take mount or draft roles',()=>{
  const cards=[{id:'mira',crow:{speed:5}},{id:'other'}],actor=crypto.randomUUID();
  const apply=(roster,cmd,owner='master')=>applyRosterAction(roster,{requestId:crypto.randomUUID(),revision:0,...cmd},owner,cards,id=>owner==='master'||id==='mira',0);
  let roster=apply(undefined,{kind:'roster-add-vehicle',vehicleType:'cart'});
  const vehicleId=roster.vehicles[0].id;
  for(const type of ['dog','cat','goat','wolf']){
    const descriptor=crowsPetCatalog[type],profile=getCrowOpponent(crowsPetProfileId(type));
    assert.equal(descriptor.stamina,profile.stamina);assert.equal(descriptor.speed,profile.speed.walk);assert.equal(descriptor.slots,profile.slots);
    assert.equal(crowsPetCanRide(type),false);assert.equal(descriptor.ordinary,true);
    const requestId=crypto.randomUUID(),create={kind:'roster-add-pet',heroId:'mira',petType:type,label:'Pet '+type,requestId};
    assert.equal(apply(roster,{...create,heroId:'other'},actor),null);
    roster=apply(roster,create,actor);assert.equal(apply(roster,create,actor),roster);
    const pet=roster.pets.find(p=>p.id===requestId);assert.equal(battlePetMountCapacity(pet,roster,undefined),0);
    assert.equal(rosterView(roster,cards,true).pets.find(p=>p.id===requestId).mountable,false);
    assert.equal(apply(roster,{kind:'roster-set-member',heroId:'mira',mode:'mount',petId:requestId}),null);
    assert.equal(apply(roster,{kind:'roster-set-harness',petId:requestId,vehicleId}),null);
  }
  assert.equal(crowsPetCanRide('riding-horse'),true);
  assert.equal(crowTravelProjection(roster,['mira'],undefined).animalSpeed,5);
  assert.deepEqual(readStoredRoster(JSON.parse(JSON.stringify(roster)),cards),roster);
  assert.equal(rosterView(roster,[cards[1]],false).pets.length,0);
});

test('owned vehicle attendance follows its owner, not its driver; legacy shared is preserved',()=>{
  const cards=[{id:'mira'},{id:'ren'},{id:'ivo'}];
  const id=crypto.randomUUID(),shared=crypto.randomUUID(),actor=crypto.randomUUID();
  const apply=(roster,cmd,{who='master',active=cards.map(c=>c.id)}={})=>applyRosterAction(roster,
    {requestId:crypto.randomUUID(),revision:0,...cmd},who,cards,()=>true,0,undefined,active);
  const create={kind:'roster-add-vehicle',requestId:id,vehicleType:'canoe',ownerId:'mira'};
  assert.equal(apply(undefined,create,{who:actor}),null);
  const owned=apply(undefined,create);
  assert.equal(owned.vehicles[0].ownerId,'mira');
  const legacy=apply(owned,{kind:'roster-add-vehicle',requestId:shared,vehicleType:'rowboat'});
  assert.equal(legacy.vehicles[1].ownerId,undefined);
  assert.deepEqual(readStoredRoster(JSON.parse(JSON.stringify(legacy)),cards),legacy);
  assert.equal(apply(legacy,{kind:'roster-set-vehicle-owner',vehicleId:shared,ownerId:'mira'},{who:actor}),null);
  assert.equal(apply(legacy,{kind:'roster-set-vehicle-owner',vehicleId:shared,ownerId:'mira'},{active:['ren']}),null);
  const seats=apply(legacy,{kind:'roster-set-member',heroId:'ren',mode:'driver',vehicleId:id});
  assert.equal(seats.vehicles[0].ownerId,'mira');
  assert.equal(crowTravelProjection(seats,['mira','ren']).assignments[1].speed,5);
  assert.equal(crowTravelProjection(seats,['ren']).assignments[0].speed,null);
  assert.equal(apply(legacy,{kind:'roster-set-member',heroId:'ren',mode:'driver',vehicleId:id},{active:['ren']}),null);
  assert.deepEqual(rosterView(legacy,[cards[1]],false,undefined,undefined,['ren']).vehicles.map(v=>v.id),[shared]);
  assert.deepEqual(rosterView(legacy,[cards[0]],false,undefined,undefined,['ren']).vehicles.map(v=>v.id),[id,shared]);
  const assigned=apply(legacy,{kind:'roster-set-vehicle-owner',vehicleId:shared,ownerId:'mira'});
  assert.equal(assigned.vehicles[1].id,shared);
  assert.equal(assigned.vehicles[1].ownerId,'mira');
  assert.equal(crowsPetCatalog.camel.speed,8);
  assert.equal(crowsPetCatalog.camel.draftSlots,0,'PT3 p47 Large animal can haul; no Draft Animal capacity exception');
  assert.equal(crowsVehicleSpeed('cart',[crowsPetCatalog.camel]),8);
});

test('empty owned vehicle parks at a reachable stash and cannot teleport or be boarded from remote',()=>{
  const cards=[{id:'mira'},{id:'ren'}],id=crypto.randomUUID(),stash=crypto.randomUUID(),actor=crypto.randomUUID();
  const apply=(roster,cmd,{who='master',active=['mira','ren'],places=[],canManage=()=>true}={})=>
    applyRosterAction(roster,{requestId:crypto.randomUUID(),revision:0,...cmd},who,cards,canManage,0,undefined,active,places);
  const own=apply(undefined,{kind:'roster-add-vehicle',requestId:id,vehicleType:'canoe',ownerId:'mira'});
  const park={kind:'roster-set-vehicle-stash',vehicleId:id,stashId:stash};
  assert.equal(apply(own,park),null);
  assert.equal(apply(own,park,{who:actor,places:[stash],canManage:x=>x==='ren'}),null);
  const parked=apply(own,park,{who:actor,places:[stash],canManage:x=>x==='mira'});
  assert.equal(parked.vehicles[0].stashId,stash);
  assert.deepEqual(readStoredRoster(JSON.parse(JSON.stringify(parked)),cards),parked);
  assert.equal(rosterView(parked,[cards[0]]).vehicles[0].locationUnavailable,true);
  assert.equal(rosterView(parked,[cards[1]]).vehicles.length,0);
  assert.equal(apply(parked,{kind:'roster-set-vehicle-stash',vehicleId:id,stashId:null}),null);
  assert.equal(apply(parked,{kind:'roster-set-member',heroId:'ren',mode:'driver',vehicleId:id}),null);
  const retrieved=apply(parked,{kind:'roster-set-vehicle-stash',vehicleId:id,stashId:null},{places:[stash]});
  assert.equal(retrieved.vehicles[0].id,id);assert.equal(retrieved.vehicles[0].stashId,undefined);
});

test('legacy global shared stock still works when physical stash restrictions are not enabled',()=>{
  const id=crypto.randomUUID(),entryId=crypto.randomUUID(),cards=[{id:'mira'}];
  const inventory={entries:[{id:entryId,holder:'shared',name:'Rope',quantity:1}]};
  const action=(kind,data)=>({kind,requestId:crypto.randomUUID(),revision:0,...data});
  const apply=(roster,cmd,legacyGlobalStock)=>applyRosterAction(roster,cmd,'master',cards,()=>true,0,inventory,['mira'],[],legacyGlobalStock);
  const roster=apply(undefined,action('roster-add-vehicle',{requestId:id,vehicleType:'cart'}),true);
  const command=action('roster-set-cargo',{entryId,vehicleId:id,quantity:1,stackSize:1,slotsPerStack:1});
  assert.equal(apply(roster,command,false),null,'physical shared stash cannot reserve cargo on party vehicle');
  const loaded=apply(roster,command,true);
  assert.ok(loaded);
  assert.equal(apply(loaded,action('roster-set-cargo',{entryId,vehicleId:null}),false),null);
  const unloaded=apply(loaded,action('roster-set-cargo',{entryId,vehicleId:null}),true);
  assert.ok(unloaded);assert.equal(unloaded.cargo.length,0);
});
