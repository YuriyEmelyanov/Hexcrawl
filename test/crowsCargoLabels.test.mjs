import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rosterView} from '../scripts/vtt-preview/roster.mjs';

test('roster cargo label provenance is attached only to authorised visible loads',()=>{
  const roster={vehicles:[],members:[],pets:[{id:'moss',heroId:'owner',type:'donkey',stamina:5},{id:'otherPet',heroId:'other',type:'donkey',stamina:5}],cargo:[
    {entryId:'rope',petId:'moss',quantity:1,stackSize:1,slotsPerStack:1},
    {entryId:'ration',petId:'otherPet',quantity:2,stackSize:2,slotsPerStack:1}
  ]};
  const inventory={entries:[
    {id:'rope',holder:'owner',name:'Rope',quantity:1,gear:{catalogue:'Rope'}},
    {id:'ration',holder:'other',name:'Ration',quantity:6,gear:{catalogue:'Ration'}},
    {id:'spare',holder:'owner',name:'Rope',quantity:1,gear:{catalogue:'Rope'}},
    {id:'shared',holder:'shared',name:'Manual name',quantity:1},
    {id:'private',holder:'private-unrelated-stash',name:'Private name',quantity:1}
  ]};
  const owner=rosterView(roster,[{id:'owner'}],false,inventory);
  assert.deepEqual(owner.cargo.map(load=>load.entryId),['rope']);
  assert.deepEqual(owner.cargoStock,[{id:'rope',name:'Rope',quantity:1,holder:'owner',stackSize:1,slotsPerStack:1,catalogue:'Rope'},
    {id:'spare',name:'Rope',quantity:1,holder:'owner',stackSize:1,slotsPerStack:1},{id:'shared',name:'Manual name',quantity:1,holder:'shared'}]);
  const stranger=rosterView(roster,[{id:'stranger'}],false,inventory);
  assert.deepEqual(stranger.cargo,[]);
  assert.deepEqual(stranger.cargoStock,[{id:'shared',name:'Manual name',quantity:1,holder:'shared'}]);
});
