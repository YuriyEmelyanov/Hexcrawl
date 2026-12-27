import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {makePlayerArchive} from '../src/vttPlayerArchive.ts';
import {shoreRoutes,shoreKey,observeOverview,startOverview} from '../scripts/vtt-preview/connected-overview-room.mjs';
import {candidateRoom,nextRoom,roomView,serialiseRoom,restoreRoom,chatMovement,guestTravelReplay,travelFrameView} from '../scripts/vtt-preview/room-model.mjs';
const icon='/poi/v2/land/cave.svg',village='/poi/v2/land/village.svg',icons=new Set([icon,village]);
const point=(q,icon,id,discovery,label)=>({q,r:0,icon,visibilityKey:`poi:${id}`,discovery,label,fill:'#aaaaaa'});
function fixture(forest=false,position={q:0,r:0}){
 const save=regionFixture();save.ui.crowsEnabled=true;save.map.roads=[];save.map.rivers=[];save.map.biomeOverrideByHexKey=forest?{'0,0':'plain_mixed_forest','1,0':'open_hills'}:{};
 save.map.regions[0].hexes=[0,1,2,3,4,5].map(q=>({q,r:0}));save.map.regions[0].heightLevel=1;save.map.regions[0].biomeId='open_plains';save.map.regions[1].hexes=[{q:6,r:0}];
 const room=candidateRoom({save,position,routes:[],marks:[],connectedOverview:true,pois:[point(0,village,'village','passage','home'),point(3,icon,'cave',null,'cave'),point(5,icon,'secret',null,'secret')]},icons);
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
 assert.ok(!r.history.includes('1,0'));assert.equal(roomView(r,true).visibility['hex:1,0'],'unseen');
 r=await act(r,'set-object-visibility',{visibility:'hide',targets:['hex:1,0']});
 assert.equal(roomView(r,false).cells.find(c=>c.q===0&&c.r===0).edgeColors[0],null);
});

test('pre-start contextual revelation survives recovery and becomes part of the initial map fragment',async()=>{
 let r=fixture(false,null);
 assert.equal(roomView(r,false).position,null);
 r=await act(r,'set-object-visibility',{visibility:'show',targets:['hex:3,0','poi:cave']});
 assert.ok(roomView(r,false).cells.some(c=>c.q===3));assert.deepEqual(labels(r),['cave']);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);
 assert.deepEqual(labels(r),['cave']);
 r=await act(r,'place-party',{position:{q:0,r:0}});
 assert.ok(r);assert.deepEqual(labels(r),['cave','home']);assert.equal(roomView(r,false).position.q,0);
 r=await east(r);assert.deepEqual(labels(r),[]);
});
test('replay keeps pinned world animation but cannot output a cross-fragment sequence',async()=>{
 let r=fixture();
 r=await act(r,'set-area-visibility',{scope:'world',visibility:'pin'});
 const proposed=await act(r,'propose-route',{route:[0,0]},false);
 const arrived=await act(proposed,'confirm');
 assert.ok(arrived);
 const replay=guestTravelReplay(arrived,String(proposed.state.revision));
 assert.ok(replay);
 const frames=[...replay.frames];
 assert.deepEqual(frames.map(f=>roomView(f.room,false).position.q),[0,1,2]);
 assert.ok(frames.every(f=>!JSON.stringify(roomView(f.room,false)).includes('poi:secret')));
 const unpinned=await act(arrived,'set-area-visibility',{scope:'world',visibility:'auto'});
 assert.equal(guestTravelReplay(unpinned,String(proposed.state.revision)),null);
 assert.equal(travelFrameView(frames[0].room,true,unpinned,unpinned.state.revision),null);
});
test('a pinned known cave reconnects on physical arrival, not merely because it remains on screen',async()=>{
 let r=fixture();
 r=await act(r,'set-object-visibility',{visibility:'pin',targets:['poi:cave']});
 r=await east(r);assert.deepEqual(labels(r),['cave']);
 r=await east(r);assert.deepEqual(labels(r),['cave']);
 r=await east(r);assert.deepEqual(labels(r),['cave','home']);
});
test('a manually shown remote road reconnects on meeting it; a master-hidden road cannot orient the party',async()=>{
 const distantKey='road:1:3,0_4,0';
 let r=fixture();
 r={...r,routes:[{kind:'road',visibilityKey:distantKey,width:2,points:[[145.492,0],[193.990,0]]}],
  authorSave:{...r.authorSave,map:{...r.authorSave.map,roads:[{id:1,segments:[{kind:'road',from:{q:3,r:0},to:{q:4,r:0}}]}]}}};
 r=await act(r,'set-object-visibility',{visibility:'show',targets:[distantKey]});
 r=await east(r);assert.equal(roomView(r,false).routes.length,0);assert.deepEqual(labels(r),[]);
 r=await east(r);assert.deepEqual(labels(r),[]);
 r=await east(r);assert.ok(roomView(r,false).routes.length);assert.deepEqual(labels(r),['home']);
 const hiddenKey='road:1:0,0_1,0';let hidden=fixture();
 hidden={...hidden,routes:[{kind:'road',visibilityKey:hiddenKey,width:2,points:[[0,0],[48.497,0]]}],
  authorSave:{...hidden.authorSave,map:{...hidden.authorSave.map,roads:[{id:1,segments:[{kind:'road',from:{q:0,r:0},to:{q:1,r:0}}]}]}}};
 hidden=await act(hidden,'set-object-visibility',{visibility:'hide',targets:[hiddenKey]});
 hidden=await east(hidden);assert.deepEqual(labels(hidden),[]);assert.equal(roomView(hidden,false).routes.length,0);
});

test('a master-hidden shoreline cannot secretly register a geographical anchor',async()=>{
 let r=fixture();
 const a=r.cells.get('0,0'),b={...r.cells.get('1,0'),water:'lake'};
 const cells=new Map(r.cells);cells.set('1,0',b);
 const shore=shoreKey(a,b),routes=shoreRoutes(cells);
 assert.ok(routes.some(r=>r.visibilityKey===shore));
 r={...r,cells,routes,mapMemory:{cells:{},areas:{}},visibilityOverrides:{[shore]:'hide'}};
 r={...r,overview:startOverview(r)};
 r={...r,overview:observeOverview(r,r.state.position)};
 assert.equal(r.overview.knowledge.anchors[shore],undefined);
 const restored=await act(r,'set-object-visibility',{visibility:'auto',targets:[shore]});
 assert.ok(restored.overview.knowledge.anchors[shore]?.length);
});

test('hidden lake boundary does not tint the observed land, but raising sight retains the wet cell',async()=>{
 let r=fixture();
 const cells=new Map(r.cells);cells.set('2,0',{...cells.get('2,0'),water:'lake'});
 r={...r,cells,routes:shoreRoutes(cells)};
 let view=roomView(r,false);
 assert.equal(view.cells.find(c=>c.q===1).edgeColors[0],null);
 assert.ok(!view.cells.some(c=>c.q===2));
 assert.equal(view.routes.filter(x=>x.kind==='shore').length,0);
 r=await act(r,'set-overview-height',{high:true});view=roomView(r,false);
 assert.ok(view.cells.some(c=>c.q===2&&c.water==='lake'));
 assert.ok(view.routes.some(x=>x.kind==='shore'));
});
test('a remote revealed landmark carries only a neutral marker colour until its terrain is visible',async()=>{
 let r=fixture();
 r=await act(r,'set-object-visibility',{visibility:'show',targets:['poi:cave']});
 let view=roomView(r,false),cave=view.pois.find(p=>p.label==='cave');
 assert.equal(cave.fill,'#b7af93');assert.ok(!view.cells.some(c=>c.q===3));
 assert.equal(roomView(r,true).pois.find(p=>p.label==='cave').fill,'#aaaaaa');
 r=await act(r,'set-object-visibility',{visibility:'show',targets:['hex:3,0']});
 view=roomView(r,false);assert.ok(view.cells.some(c=>c.q===3));assert.equal(view.pois.find(p=>p.label==='cave').fill,'#aaaaaa');
});

test('crossing a known river offroad into dense forest does not reconnect old map; edge remains intact across reload',async()=>{
 const {getHexEdgesAsVertexPairs}=await import('../src/riverModel/regionGeometry.ts');
 const edge=getHexEdgesAsVertexPairs({q:0,r:0}).find(e=>e.neighborHex.q===1&&e.neighborHex.r===0);
 const id='river:1:'+edge.edgeKey.replaceAll('.','d').replaceAll('|','_');
 const river={kind:'river',width:4,visibilityKey:id,points:[edge.from,edge.to].map(p=>p.key.split(',').map(Number))};
 let r=fixture();
 const cells=new Map(r.cells);cells.set('1,0',{...cells.get('1,0'),biome:'plain_mixed_forest'});
 r={...r,cells,routes:[river],mapMemory:{cells:{},areas:{}}};
 r={...r,overview:startOverview(r)};
 r={...r,overview:observeOverview(r,r.state.position)};
 assert.ok(r.overview.knowledge.anchors[id]?.length);
 r=await east(r);
 assert.equal(r.overview.knowledge.active,null);
 assert.deepEqual(labels(r),[]);
 assert.equal(roomView(r,false).cells.length,1);
 assert.equal(roomView(r,false).routes.filter(v=>v.kind==='river').length,1);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);
 assert.ok(r);
 r=await act(r,'set-overview-height',{high:false});
 assert.equal(r.overview.knowledge.active,null);
 assert.deepEqual(labels(r),[]);
 assert.equal(roomView(r,false).routes.filter(v=>v.kind==='river').length,1);
});

async function waterBendFixture({connected=true,boat=true,shoreline=false,hideDeparture=false,forest=true,crossing=false,chain=false}={}){
 const {getHexEdgesAsVertexPairs}=await import('../src/riverModel/regionGeometry.ts');
 const a={q:0,r:0},b={q:1,r:0},junction={q:0,r:1};
 const outsideA=connected?junction:{q:-1,r:0},outsideB=connected?junction:{q:2,r:0};
 let r=fixture();
 const cells=new Map(r.cells);
 for(const p of [a,b])cells.set(p.q+','+p.r,{...cells.get(p.q+','+p.r),biome:forest?'plain_mixed_forest':'open_plains'});
 const edgeRoute=(from,to)=>{
  const e=getHexEdgesAsVertexPairs(from).find(e=>e.neighborHex.q===to.q&&e.neighborHex.r===to.r);
  return {kind:'river',width:4,visibilityKey:'river:1:'+e.edgeKey.replaceAll('.','d').replaceAll('|','_'),points:[e.from,e.to].map(p=>p.key.split(',').map(Number))};
 };
 if(shoreline)for(const p of [outsideA,outsideB])cells.set(p.q+','+p.r,{...p,water:'lake',height:1,biome:null});
 else for(const p of [outsideA,outsideB])if(!cells.has(p.q+','+p.r))cells.set(p.q+','+p.r,{...p,height:1,biome:'plain_mixed_forest',water:null});
 const routes=shoreline?shoreRoutes(cells):[edgeRoute(a,outsideA),edgeRoute(b,outsideB)];
 if(crossing)routes.push(edgeRoute(a,b));
 if(chain){const c={q:2,r:0},j={q:1,r:1};cells.set('2,0',{...cells.get('2,0'),biome:'plain_mixed_forest'});cells.set('1,1',{...j,height:1,biome:'plain_mixed_forest',water:null});routes.push(edgeRoute(b,j),edgeRoute(c,j));}
 const departure=shoreline?shoreKey(a,outsideA):routes[0].visibilityKey;
 const arrival=shoreline?shoreKey(b,outsideB):routes[1].visibilityKey;
 assert.notEqual(departure,arrival);
 r={...r,cells,routes,mapMemory:{cells:{},areas:{}},visibilityOverrides:hideDeparture?{[departure]:'hide'}:{}};
 r={...r,overview:startOverview(r)};
 r=await act(r,'set-overview-height',{high:false});
 assert.ok(r);
 if(boat){r=await nextRoom(r,{kind:'expedition',revision:r.state.revision,op:'day',boat:true},true,{sharedHeroControl:true});assert.ok(r);assert.equal(r.expedition.day.boat,true);}
 assert.deepEqual(labels(r),['home']);
 assert.equal(Boolean(r.overview.knowledge.anchors[departure]?.length),!hideDeparture);
 if(forest)assert.equal(r.overview.knowledge.anchors[arrival],undefined,'the next edge is not already known');
 return r;
}

test('boat follows a river bend whose consecutive edges share a vertex, preserving its old fragment',async()=>{
 let r=await waterBendFixture();
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.equal(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),['home']);
 assert.equal(roomView(r,false).position.q,1);
});
test('boat does not connect disjoint sections merely because a river ID matches',async()=>{
 let r=await waterBendFixture({connected:false});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.notEqual(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),[]);
 assert.equal(roomView(r,false).position.q,0);
});
test('walking along the next shoreline edge preserves the known fragment at the shore bend',async()=>{
 let r=await waterBendFixture({boat:false,shoreline:true});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.equal(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),['home']);
});
test('a hidden departure river cannot serve as evidence of waterway continuity',async()=>{
 let r=await waterBendFixture({hideDeparture:true});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.notEqual(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),[]);
});
test('disconnected shorelines do not orient a party into a previous fragment',async()=>{
 let r=await waterBendFixture({connected:false,boat:false,shoreline:true});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.notEqual(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),[]);
});
test('walking continuously along a riverbank in dense forest retains all visited hexes across bends',async()=>{
 let r=await waterBendFixture({boat:false,chain:true});
 const origin=r.overview.knowledge.active;
 for(let q=1;q<=2;q++){
   r=await east(r);
   assert.equal(r.overview.knowledge.active,origin);
   assert.deepEqual(labels(r),['home']);
   assert.equal(roomView(r,false).position.q,q);
   assert.deepEqual(roomView(r,false).cells.map(c=>c.q).sort((a,b)=>a-b),Array.from({length:q+1},(_,i)=>i));
   assert.equal(roomView(r,false).routes.filter(v=>v.kind==='river').length,q===1?3:4);
   r=restoreRoom(serialiseRoom(r),icons);
 }
});
test('walking along the river on open terrain retains the known map',async()=>{
 let r=await waterBendFixture({boat:false,forest:false});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.equal(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),['home']);
 assert.equal(roomView(r,false).position.q,1);
});
test('foot travel does not join disconnected river edges sharing an ID',async()=>{
 let r=await waterBendFixture({boat:false,connected:false});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.notEqual(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),[]);
});
test('crossing the river at a bend without a road is not walking along its bank',async()=>{
 let r=await waterBendFixture({boat:false,crossing:true});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.notEqual(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),[]);
});
test('a hidden departure river cannot orient a foot party',async()=>{
 let r=await waterBendFixture({boat:false,hideDeparture:true});
 const origin=r.overview.knowledge.active;
 r=await east(r);
 assert.notEqual(r.overview.knowledge.active,origin);
 assert.deepEqual(labels(r),[]);
});

test('shore disclosure exposes its wet hex, respects a manually hidden lake and keeps its anchor',async()=>{
 let r=fixture(true);
 const cells=new Map(r.cells);
 cells.set('1,0',{...cells.get('1,0'),water:'lake'});
 cells.set('2,0',{...cells.get('2,0'),water:'lake'});
 const routes=shoreRoutes(cells),local=shoreKey(cells.get('0,0'),cells.get('1,0')),remote=shoreKey(cells.get('2,0'),cells.get('3,0'));
 r={...r,cells,routes,mapMemory:{cells:{},areas:{}}};
 r={...r,overview:startOverview(r)};
 r={...r,overview:observeOverview(r,r.state.position)};
 assert.deepEqual(roomView(r,false).cells.map(x=>x.q).sort(),[0,1]);
 assert.ok(r.overview.knowledge.anchors[local]?.length);
 r=await act(r,'set-object-visibility',{visibility:'pin',targets:[remote]});
 assert.ok(roomView(r,false).cells.some(x=>x.q===2&&x.water==='lake'));
 assert.ok(!roomView(r,false).cells.some(x=>x.q===3));
 r=await act(r,'set-object-visibility',{visibility:'hide',targets:['hex:2,0']});
 assert.ok(!roomView(r,false).cells.some(x=>x.q===2));
 r=restoreRoom(serialiseRoom(r),icons);
 assert.ok(roomView(r,false).cells.some(x=>x.q===1&&x.water==='lake'));
 assert.ok(!roomView(r,false).cells.some(x=>x.q===2));
});

test('discovery and explicit hiding are separate for known points, including guest recovery and archive',async()=>{
 let r=fixture();
 const noteId=label=>roomView(r,true).pois.find(p=>p.label===label).noteId;
 const change=async(label,discovery)=>{r=await act(r,'set-poi-discovery',{noteId:noteId(label),discovery});assert.ok(r);};
 const archive=()=>makePlayerArchive(roomView(r,false),[]).map.pois.map(p=>p.label);
 await change('cave','interaction');
 assert.deepEqual(labels(r),['home']);
 await change('home','interaction');
 assert.deepEqual(labels(r),['home'],'already seen point is not unlearned by reclassification');
 r=restoreRoom(serialiseRoom(r),icons);
 assert.deepEqual(labels(r),['home']);assert.deepEqual(archive(),['home']);
 r=await act(r,'set-overview-height',{high:false});
 assert.deepEqual(labels(r),['home'],'refreshing local sight does not erase the point');
 r=await act(r,'set-object-visibility',{visibility:'pin',targets:['poi:village']});
 await change('home','exploration');await change('home','interaction');
 assert.deepEqual(labels(r),['home'],'pin survives discovery changes');
 r=await act(r,'set-object-visibility',{visibility:'hide',targets:['poi:village']});
 assert.deepEqual(labels(r),[]);assert.deepEqual(archive(),[]);
 r=restoreRoom(serialiseRoom(r),icons);
 assert.deepEqual(labels(r),[]);assert.deepEqual(archive(),[]);
 for(let q=1;q<=3;q++)r=await east(r);
 assert.deepEqual(labels(r),[],'fresh secret is not discovered by passage');
 assert.deepEqual(archive(),[]);
});

test('auto retracts accidentally exposed unseen swamp, even after hide or reload, but preserves real sightings',async()=>{
 let r=fixture();
 const cells=new Map(r.cells);for(const q of [4,5])cells.set(`${q},0`,{...cells.get(`${q},0`),biome:'swamp'});r={...r,cells};
 const targets=['hex:4,0','hex:5,0'];
 const exposed=()=>roomView(r,false).cells.filter(cell=>cell.biome==='swamp').map(cell=>cell.q).sort();
 const reload=()=>{r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);};
 assert.deepEqual(exposed(),[]);
 r=await act(r,'set-object-visibility',{visibility:'show',targets});assert.deepEqual(exposed(),[4,5]);
 r=await act(r,'set-object-visibility',{visibility:'auto',targets});assert.deepEqual(exposed(),[]);
 assert.equal(roomView(r,true).visibility['hex:4,0'],'unseen');assert.equal(r.overview.knowledge.elements['hex:4,0'],undefined);
 reload();assert.deepEqual(exposed(),[]);
 r=await act(r,'set-object-visibility',{visibility:'pin',targets});assert.deepEqual(exposed(),[4,5]);
 r=await act(r,'set-object-visibility',{visibility:'hide',targets});assert.deepEqual(exposed(),[]);
 r=await act(r,'set-object-visibility',{visibility:'auto',targets});assert.deepEqual(exposed(),[]);
 reload();assert.deepEqual(exposed(),[]);
 // Naturally observed terrain is not discarded when its manual override is reset.
 const actual='hex:1,0';assert.ok(r.history.includes('1,0'));
 r=await act(r,'set-object-visibility',{visibility:'show',targets:[actual]});
 r=await act(r,'set-object-visibility',{visibility:'auto',targets:[actual]});
 assert.equal(r.mapMemory.cells['1,0'].biome,'open_plains');assert.ok(roomView(r,false).cells.some(c=>c.q===1));
});

test('auto preserves naturally observed terrain now outside current sight while resetting a manual pin',async()=>{
 let r=fixture();
 const roadSegments=[0,1,2,3].map(q=>({from:{q,r:0},to:{q:q+1,r:0},kind:'road'}));
 const roadRoutes=roadSegments.map(({from,to})=>({kind:'road',visibilityKey:`road:1:${from.q},0_${to.q},0`,width:2,points:[[from.q*48.497,0],[to.q*48.497,0]]}));
 r={...r,routes:roadRoutes,authorSave:{...r.authorSave,map:{...r.authorSave.map,roads:[{id:1,segments:roadSegments}]}}};
 r=await east(r);r=await east(r);r=await east(r);
 const id='hex:0,0';assert.ok(roomView(r,false).rememberedKeys.includes('0,0'));
 r=await act(r,'set-object-visibility',{visibility:'pin',targets:[id]});assert.ok(!roomView(r,false).rememberedKeys.includes('0,0'));
 r=await act(r,'set-object-visibility',{visibility:'auto',targets:[id]});assert.ok(roomView(r,false).rememberedKeys.includes('0,0'));
});

test('guest receives only names of authorized river strokes, including connected memory, never the hidden registry', async()=>{
 let r=await waterBendFixture({boat:false,chain:true});
 const {getHexEdgesAsVertexPairs}=await import('../src/riverModel/regionGeometry.ts');
 const edge=getHexEdgesAsVertexPairs({q:5,r:0}).find(e=>e.neighborHex.q===6&&e.neighborHex.r===0);
 const hidden={kind:'river',width:4,visibilityKey:'river:2:'+edge.edgeKey.replaceAll('.','d').replaceAll('|','_'),points:[edge.from,edge.to].map(p=>p.key.split(',').map(Number))};
 const localName={ru:'Серебряная река',en:'Silver River'},hiddenName={ru:'Тайная река',en:'HIDDEN_RIVER_NAME'};
 const name=(pair)=>({...pair,kind:'river',model:'germanic',revision:1});
 r={...r,routes:[...r.routes,hidden],authorSave:{...r.authorSave,map:{...r.authorSave.map,toponyms:{...r.authorSave.map.toponyms,names:{'river:1':name(localName),'river:2':name(hiddenName)}}}}};
 const publicView=()=>roomView(r,false);
 const privateKeys=['HIDDEN_RIVER_NAME','Тайная река','toponyms','visibilityKey'];
 const checkPrivate=()=>privateKeys.forEach(k=>assert.ok(!JSON.stringify(publicView()).includes(k),k));
 assert.ok(publicView().routes.some(route=>route.kind==='river'));
 assert.ok(publicView().routes.filter(route=>route.kind==='river').every(route=>JSON.stringify(route.riverName)===JSON.stringify(localName)));
 checkPrivate();
 r=await east(r);r=await east(r);
 const rivers=publicView().routes.filter(route=>route.kind==='river');assert.equal(rivers.length,4,'connected remembered segments plus the current river');
 assert.ok(rivers.every(route=>JSON.stringify(route.riverName)===JSON.stringify(localName)));checkPrivate();
 r=await act(r,'set-object-visibility',{visibility:'show',targets:[hidden.visibilityKey]});
 assert.ok(publicView().routes.some(route=>route.riverName?.en===hiddenName.en));
 r=await act(r,'set-object-visibility',{visibility:'hide',targets:[hidden.visibilityKey]});checkPrivate();
 const archive=makePlayerArchive({...publicView(),mapMode:'crows'},[]);
 assert.ok(archive.map.routes.some(route=>route.riverName?.ru===localName.ru));
 assert.ok(!JSON.stringify(archive).includes(hiddenName.en));
});
