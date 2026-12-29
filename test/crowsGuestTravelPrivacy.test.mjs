import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView} from '../scripts/vtt-preview/room-model.mjs';
import {emptyExpedition,expeditionView,guestTravelEdges} from '../scripts/vtt-preview/expedition.mjs';
import {dawn} from '../src/crowsDay.ts';
import {pace} from '../src/expedition.ts';
import {normalizeRoadSegmentKey,getSharedHexEdgeVertexKeys} from '../src/regionDocument.ts';
import {toPixel} from '../src/rendering/baseHexArtwork.ts';

const p0={q:0,r:0},p1={q:1,r:0}, encode=k=>k.replace(/\./g,'d').replace(/\|/g,'_');
const segment=normalizeRoadSegmentKey(p0,p1),edge=getSharedHexEdgeVertexKeys(p0,p1).sort().join('|');
const roadKey='road:1:'+encode(segment),riverKey='river:5:'+encode(edge);
const roadStroke={kind:'road',width:2,points:[[0,0],[toPixel(1,0).x,0]],visibilityKey:roadKey};
const riverStroke={kind:'river',width:3,points:edge.split('|').map(k=>k.split(',').map(Number)),visibilityKey:riverKey};
const bridgeMark={kind:'bridge',x:toPixel(1,0).x/2,y:0,visibilityKey:roadKey+':bridge'};
function fixture({canonicalRoad=false,canonicalRiver=false,bridge=false,art=false,hidden=false,limit=null}={}){
 const save=regionFixture();save.ui.crowsEnabled=true;save.map.biomeOverrideByHexKey={};
 save.map.regions[0].hexes=[p0,p1,{q:2,r:0},{q:3,r:0}];save.map.regions[0].heightLevel=1;save.map.regions[0].biomeId='open_plains';save.map.regions[1].hexes=[{q:4,r:0}];
 save.map.roads=canonicalRoad?[{id:1,segments:[{from:p0,to:p1,kind:'road'}]}]:[];
 save.map.rivers=canonicalRiver?[{id:5,vertexPath:edge.split('|').map(key=>({key,x:Number(key.split(',')[0]),y:Number(key.split(',')[1])}))}]:[];
 save.map.crossings=bridge?[{roadId:1,riverId:5,roadSegmentKey:segment,riverEdgeKey:edge,kind:'bridge'}]:[];
 const room=candidateRoom({save,position:p0,routes:art?[...(canonicalRoad?[roadStroke]:[]),...(canonicalRiver?[riverStroke]:[])]:[],marks:art&&bridge?[bridgeMark]:[],pois:[]},new Set());
 const id='11111111-1111-4111-8111-111111111111';
 return {...room, ...(hidden&&{visibilityOverrides:{[roadKey]:'hide',[riverKey]:'hide',[roadKey+':bridge']:'hide'}}), expedition:{...emptyExpedition(),clock:true,day:{...dawn,manualRange:limit}},heroCards:[{id,name:'A',description:'',crow:{edition:'PT3',version:1,speed:5}}],inventory:{version:1,entries:[]}};
}
const propose=(r,route,master=false)=>nextRoom(r,{kind:'propose-route',revision:r.state.revision,route},master,{});
const projected=(r,route)=>{const a=roomView(r,false);return guestTravelEdges(r,a,route);};

test('Hidden and absent road, river, crossing produce identical public range, but GM sees the true mechanics',async()=>{
 const absent=fixture(),hidden=fixture({canonicalRoad:true,canonicalRiver:true,bridge:true,art:true,hidden:true});
 assert.deepEqual(roomView(absent,false).crowRange,roomView(hidden,false).crowRange);
 const a=await propose(absent,[0]),b=await propose(hidden,[0]);assert.ok(a&&b);
 assert.deepEqual(roomView(a,false).crowRange,roomView(b,false).crowRange);
 assert.equal(pace(expeditionView(a)).day.total,2);
 assert.equal(pace(expeditionView(b)).day.total,3);
 const unknownA=await propose(a,[0,0,3]),unknownB=await propose(b,[0,0,3]);
 assert.ok(unknownA&&unknownB);
 for(const r of [unknownA,unknownB]){
   assert.deepEqual(roomView(r,false).crowRange,{known:false});
   const guest=expeditionView(r,[],()=>false,null);
   assert.equal(guest.steps,0);assert.deepEqual(guest.segments,[]);assert.equal(guest.routeDelta,0);
   assert.equal(pace(guest).day.total,2);
 }
});

test('Disclosed road, river and bridge influence forecast; hidden artwork never supplies a bonus',async()=>{
 const base=fixture(), road=fixture({canonicalRoad:true,art:true}), river=fixture({canonicalRiver:true,art:true}), bridge=fixture({canonicalRoad:true,canonicalRiver:true,bridge:true,art:true});
 for(const [r,remaining] of [[base,1],[road,2],[{...river,visibilityOverrides:{[riverKey]:'pin'}},0],[{...bridge,visibilityOverrides:{[riverKey]:'pin',[roadKey]:'pin',[roadKey+':bridge']:'pin'}},2]]){
  const next=await propose(r,[0]);assert.ok(next);
  assert.equal(roomView(next,false).crowRange.remaining,remaining);
 }
});

test('Before actual exhaustion a guest can propose any valid route; at actual zero no guest proposal, GM still can',async()=>{
 const r=fixture({limit:1});
 const first=await propose(r,[0]);assert.ok(first);const preview=roomView(first,false).crowRange;assert.equal(preview.known,true);assert.equal(preview.remaining,0);assert.deepEqual(preview.blocked,[]);assert.ok(preview.eligible.includes(3),'known return leg remains selectable before actual movement');
 const second=await propose(first,[0,3]);assert.ok(second);assert.equal(roomView(second,false).crowRange.known,true);assert.deepEqual(roomView(second,false).crowRange.blocked,[]);
 const long=await propose(r,[0,0,3]);assert.ok(long);assert.deepEqual(roomView(long,false).crowRange,{known:false});
 const exhausted={...r,expedition:{...r.expedition,day:{...r.expedition.day,spent:1}}};
 assert.deepEqual(roomView(exhausted,false).crowRange.blocked,[0]);assert.equal(roomView(exhausted,false).crowRange.exhausted,true);
 assert.equal(await propose(exhausted,[0]),null);assert.equal(await propose(exhausted,[0,0,3]),null);
 assert.ok(await propose(exhausted,[0,0,3],true));
});
