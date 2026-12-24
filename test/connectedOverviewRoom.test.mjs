import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView,serialiseRoom,restoreRoom,chatMovement} from '../scripts/vtt-preview/room-model.mjs';
const icon='/poi/v2/land/cave.svg',village='/poi/v2/land/village.svg',icons=new Set([icon,village]);
const point=(q,icon,id,discovery,label)=>({q,r:0,icon,visibilityKey:`poi:${id}`,discovery,label,fill:'#aaaaaa'});
function fixture(forest=false){
 const save=regionFixture();save.ui.crowsEnabled=true;save.map.roads=[];save.map.rivers=[];save.map.biomeOverrideByHexKey=forest?{'0,0':'plain_mixed_forest','1,0':'open_hills'}:{};
 save.map.regions[0].hexes=[0,1,2,3,4,5].map(q=>({q,r:0}));save.map.regions[0].heightLevel=1;save.map.regions[0].biomeId='open_plains';save.map.regions[1].hexes=[{q:6,r:0}];
 const room=candidateRoom({save,position:{q:0,r:0},routes:[],marks:[],connectedOverview:true,pois:[point(0,village,'village','passage','home'),point(3,icon,'cave',null,'cave'),point(5,icon,'secret',null,'secret')]},icons);
 return {...room,masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:'0'.repeat(64)};
}
const act=(r,kind,options={},master=true)=>nextRoom(r,{kind,revision:r.state.revision,...options},master,{});
async function east(r){const proposed=await act(r,'propose',{direction:0},false);assert.ok(proposed);const next=await act(proposed,'confirm');assert.ok(next);return next;}
const labels=r=>roomView(r,false).pois.map(p=>p.label).sort();
test('live room: rumor shown at village disappears offroad, reappears upon finding the cave; no hidden actual position',async()=>{
 let r=fixture();assert.deepEqual(labels(r),['home']);
 r=await act(r,'set-object-visibility',{visibility:'show',targets:['poi:cave']});assert.ok(r);assert.deepEqual(labels(r),['cave','home']);
 const before=await act(r,'propose',{direction:0},false);r=await act(before,'confirm');assert.ok(r);assert.equal(r.state.position.q,1);assert.equal(roomView(r,false).position.q,0);assert.deepEqual(labels(r),[]);assert.ok(!JSON.stringify(roomView(r,false)).includes('poi:secret'));
 assert.equal(chatMovement(before,r).guest[0].to.q,0);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);assert.deepEqual(labels(r),[]);
 r=await east(r);assert.deepEqual(labels(r),[]);
 r=await east(r);assert.deepEqual(labels(r),['cave','home']);assert.equal(roomView(r,false).position.q,3);assert.equal(r.overview.knowledge.active,1);
});
test('pin point, biome and world are context independent; guest cannot invoke area disclosure',async()=>{
 let r=fixture();r=await act(r,'set-object-visibility',{visibility:'pin',targets:['poi:cave']});assert.deepEqual(labels(r),['cave','home']);
 r=await east(r);assert.ok(labels(r).includes('cave'));assert.ok(!labels(r).includes('home'));
 assert.equal(await act(r,'set-area-visibility',{scope:'world',visibility:'pin'},false),null);
 r=await act(r,'set-area-visibility',{scope:'world',visibility:'pin'});assert.equal(roomView(r,false).cells.length,r.cells.size);assert.ok(!labels(r).includes('secret'));
 assert.equal(roomView(r,false).position.q,r.state.position.q);
 r=await act(r,'set-area-visibility',{scope:'world',visibility:'auto'});assert.ok(roomView(r,false).cells.length<r.cells.size);
});
test('high overview is transient and the exact protocol setting does not create permanent global disclosure',async()=>{
 let r=fixture();const initial=roomView(r,false).cells.length;
 r=await act(r,'set-overview-height',{high:true});assert.ok(roomView(r,false).cells.length>initial);assert.equal(roomView(r,true).overview.high,true);
 r=await act(r,'set-overview-height',{high:false});assert.equal(roomView(r,true).overview.high,false);
 r=await act(r,'set-overview-height',{high:true});r=await east(r);assert.equal(roomView(r,true).overview.high,false);
});

test('biome transition hints carry a colour only, not the neighbouring cell; explicit hide suppresses the hint',async()=>{
 let r=fixture(true);
 // A dense forest on this height cannot see the adjacent flat ground.
 const view=roomView(r,false),here=view.cells.find(c=>c.q===0&&c.r===0);
 assert.ok(here.edgeColors[0]);assert.match(here.edgeColors[0],/^#[0-9a-f]{6}$/i);assert.equal(view.cells.some(c=>c.q===1&&c.r===0),false);
 r=await act(r,'set-object-visibility',{visibility:'hide',targets:['hex:1,0']});
 assert.equal(roomView(r,false).cells.find(c=>c.q===0&&c.r===0).edgeColors[0],null);
});
