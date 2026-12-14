import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crowsVehicleCatalog,crowsVehicleSpeed,passengerCapacity} from '../src/crowsTransport.ts';
import {applyRosterAction,readStoredRoster,rosterView} from '../scripts/vtt-preview/roster.mjs';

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
