import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom} from '../scripts/vtt-preview/room-model.mjs';
import {emptyExpedition,expeditionView,guestClassicTravelSegments} from '../scripts/vtt-preview/expedition.mjs';
import {pace} from '../src/expedition.ts';
const p0={q:0,r:0},p1={q:1,r:0},p2={q:2,r:0};
function fixture(hiddenBiome='mountains',water){
 const save=regionFixture();save.ui.crowsEnabled=false;
 const room=candidateRoom({save,position:p0,routes:[],marks:[],pois:[]},new Set());
 const party='11111111-1111-4111-8111-111111111111';
 const cells=new Map(room.cells);cells.set('0,0',{q:0,r:0,biome:'open_plains',height:1});cells.set('1,0',{q:1,r:0,biome:'open_plains',height:1});cells.set('2,0',{q:2,r:0,biome:hiddenBiome,height:1,...(water&&{water})});
 return {...room,cells,heroCards:[{id:party,name:'Hero',description:''}],expedition:{...emptyExpedition(),clock:true,costs:[{terrain:'open_plains',factor:1},{terrain:'mountains',factor:4},{terrain:'forest',factor:2}]},state:{...room.state,proposal:0,proposedRoute:[0,0]}};
}
test('Classic guest travel estimate never reads undisclosed terrain, cost or water; known cells remain usable',()=>{
 const visible={cells:[{...p0,biome:'open_plains'},{...p1,biome:'open_plains'}],routes:[],marks:[]};
 const a=fixture(),b=fixture('forest'),water=fixture('open_plains','lake');
 for(const r of [a,b,water]){
  const segments=guestClassicTravelSegments(r,visible);assert.equal(segments,null);
  const guest=expeditionView(r,[],()=>false,segments);assert.equal(guest.steps,0);assert.deepEqual(guest.segments,[]);assert.equal(pace(guest).mins,0);
  const known={...r,state:{...r.state,proposedRoute:[0]}};
  const publicSegments=guestClassicTravelSegments(known,visible);assert.deepEqual(publicSegments,[{terrain:'open_plains',factor:1}]);
  const publicView=expeditionView(known,[],()=>false,publicSegments);assert.equal(publicView.steps,1);assert.ok(pace(publicView).mins>0);
 }
 assert.notEqual(pace(expeditionView(a)).mins,pace(expeditionView(b)).mins,'GM retains true terrain cost');
});
