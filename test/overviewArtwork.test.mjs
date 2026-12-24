import test from 'node:test';
import assert from 'node:assert/strict';
import {overviewArtwork} from '../scripts/vtt-preview/overview-artwork.mjs';
import {getHexEdgesAsVertexPairs} from '../src/riverModel/regionGeometry.ts';
import {interiorWaterArtwork} from '../scripts/vtt-preview/routes.mjs';
import {shoreRoutes,rememberOverviewArtwork} from '../scripts/vtt-preview/connected-overview-room.mjs';
const c=(q,r,biome='open_plains',height=1)=>({q,r,biome,height,water:null});
const cells=(...cc)=>new Map(cc.map(x=>[`${x.q},${x.r}`,x]));
const route=(kind,visibilityKey,points)=>({kind,visibilityKey,points,width:3});
const room=(a={})=>({cells:cells(c(0,0),c(1,0),c(2,0),c(3,0)),routes:[],marks:[],pois:new Map(),...a});
const pos={q:0,r:0};
test('rivers show the complete line through the visible neighbor, not a local stump or entire hidden river',()=>{
 const flow=route('river','river:1',[[0,0],[150,0]]);
 const r=room({routes:[flow]});const a=overviewArtwork(r,pos);
 assert.deepEqual(a.cells.map(c=>c.q),[0,1]);
 const xs=a.routes.flatMap(r=>r.points.map(p=>p[0]));
 assert.ok(Math.max(...xs)>70&&Math.max(...xs)<75);assert.equal(Math.min(...xs),0);
 assert.equal(a.marks.length,0);
 assert.equal(overviewArtwork({...r,visibilityOverrides:{'river:1':'hide'}},pos).routes.length,0);
});
test('a road in an adjacent open hex is visible from above, an adjacent forest and small trail are not',()=>{
 const openRoad=route('road','road:1',[[40,0],[60,0]]),forestRoad=route('road','road:2',[[0,40],[30,40]]),trail=route('trail','road:3',[[40,2],[60,2]]);
 const r=room({cells:cells(c(0,0),c(1,0),c(0,1,'plain_mixed_forest')),routes:[openRoad,forestRoad,trail]});
 // The test approaches are strictly inside the remote hex and not local.
 assert.equal(overviewArtwork(r,pos).routes.length,0);
 const high=overviewArtwork(r,pos,{observerBoost:1});assert.deepEqual(high.routes.map(x=>x.visibilityKey),['road:1']);
 assert.equal(overviewArtwork(r,pos).routes.length,0);
});
test('only adjacent landmarks from a higher viewpoint, passage objects local, secrets do not leak',()=>{
 const pp=(q,id,discovery)=>({q,r:0,visibilityKey:`poi:${id}`,discovery,label:id});
 const r=room({pois:new Map([['0,0',[pp(0,'local','passage'),pp(0,'secret',null)]],['1,0',[pp(1,'tower','landmark'),pp(1,'cave','passage')]]])});
 assert.deepEqual(overviewArtwork(r,pos).pois.map(x=>x.label),['local']);
 assert.deepEqual(overviewArtwork(r,pos,{observerBoost:1}).pois.map(x=>x.label),['local','tower']);
});

test('a mountain obelisk is not automatically visible from two or three hexes away',()=>{
 const obelisk=(q)=>({q,r:0,visibilityKey:'poi:obelisk'+q,discovery:'landmark',label:'obelisk'});
 const r=room({cells:cells(c(0,0),c(1,0,'open_plains',1),c(2,0,'open_plains',3),c(3,0,'open_plains',3)),pois:new Map([['2,0',[obelisk(2)]],['3,0',[obelisk(3)]]])});
 for(const boost of [0,1]){
   const art=overviewArtwork(r,pos,{observerBoost:boost});
   assert.ok(art.cells.some(c=>c.q===2),'mountain terrain may still be visible');
   assert.deepEqual(art.pois,[]);
 }
 const high=room({...r,cells:cells(c(0,0,'open_plains',3),c(1,0),c(2,0),c(3,0))});
 assert.deepEqual(overviewArtwork(high,pos).pois,[]);
 assert.deepEqual(overviewArtwork(high,pos,{observerBoost:1}).pois,[]);
});

test('water sections disappear on the outer edge of the seven visible hexes; inside curves remain complete',()=>{
 const origin=c(0,0),east=c(1,0),outside=c(2,0),lake={...c(0,2),water:'lake'};
 const visible=[origin,east,c(0,1),c(-1,1),c(-1,0),c(0,-1),c(1,-1)];
 const all=cells(...visible,outside,lake);
 const make=(from,to,id)=>{
   const e=getHexEdgesAsVertexPairs(from).find(edge=>edge.neighborHex.q===to.q&&edge.neighborHex.r===to.r);
   const p=[e.from.x,e.from.y],q=[e.to.x,e.to.y];
   // The paint bends across the semantic edge. Do not lose that half of the segment.
   const middle=[(p[0]+q[0])/2+7,(p[1]+q[1])/2+3];
   return route('river','river:'+id+':'+e.edgeKey.replaceAll('.','d').replaceAll('|','_'),[p,middle,q]);
 };
 const inside=make(origin,east,1),outsideRiver=make(east,outside,2);
 const shore=shoreRoutes(all).find(r=>r.visibilityKey==='shore:0,1_0,2');
 assert.ok(shore);
 const art=overviewArtwork(room({cells:all,routes:[inside,outsideRiver,shore]}),pos);
 assert.deepEqual(new Set(art.cells.map(c=>c.q+','+c.r)),new Set(visible.map(c=>c.q+','+c.r)));
 assert.deepEqual(art.routes,[inside]);
 assert.deepEqual(interiorWaterArtwork([...visible,outside,lake],[inside,outsideRiver,shore]),[inside,outsideRiver,shore]);
 assert.deepEqual(interiorWaterArtwork(visible,[inside,outsideRiver,shore],{[shore.visibilityKey]:'pin'}),[inside,shore]);
 assert.deepEqual(interiorWaterArtwork(visible,[inside,outsideRiver,shore],{[inside.visibilityKey]:'hide'}),[]);
 const arrow={...outsideRiver,kind:'river-arrow',points:outsideRiver.points.slice(0,2),arrowSize:4};
 const rapid={...outsideRiver,kind:'rapid',points:outsideRiver.points.slice(0,2),visibilityKey:outsideRiver.visibilityKey+':rapid'};
 const waterfall={kind:'waterfall',x:outsideRiver.points[0][0],y:outsideRiver.points[0][1],visibilityKey:outsideRiver.visibilityKey+':waterfall'};
 assert.deepEqual(interiorWaterArtwork(visible,[arrow,rapid,waterfall]),[waterfall]);
 assert.deepEqual(interiorWaterArtwork(visible,[arrow,rapid,waterfall],{[waterfall.visibilityKey]:'hide'}),[]);

});
test('a local road has a short continuation even into an unseen neighbor, without revealing its terrain',()=>{
 const road=route('road','road:1',[[0,0],[150,0]]);
 const r=room({routes:[road]});
 const a=overviewArtwork(r,pos);
 const xs=a.routes.flatMap(r=>r.points.map(p=>p[0]));
 assert.ok(Math.max(...xs)>29&&Math.max(...xs)<32,'short stub beyond 24.249px edge');
 const dense=room({cells:cells(c(0,0,'plain_mixed_forest'),c(1,0),c(2,0)),routes:[road]});
 const b=overviewArtwork(dense,pos);
 assert.ok(Math.max(...b.routes.flatMap(r=>r.points.map(p=>p[0])))>29&&Math.max(...b.routes.flatMap(r=>r.points.map(p=>p[0])))<32,'small local directional clue only');
 assert.deepEqual(b.cells.map(c=>c.q),[0],'no hidden terrain is revealed');
});

test('adjacent landmark requires relative elevation even though adjacent terrain is visible',()=>{
 const castle={q:1,r:0,visibilityKey:'poi:castle',discovery:'landmark',label:'castle'};
 const r=room({pois:new Map([['1,0',[castle]]])});
 assert.deepEqual(overviewArtwork(r,pos).pois,[]);
 assert.deepEqual(overviewArtwork(r,pos,{observerBoost:1}).pois,[castle]);
 const mountain=room({...r,cells:cells(c(0,0),c(1,0,'open_plains',3))});
 assert.deepEqual(overviewArtwork(mountain,pos,{observerBoost:1}).pois,[]);
 const high=room({...r,cells:cells(c(0,0,'open_plains',2),c(1,0))});
 assert.deepEqual(overviewArtwork(high,pos).pois,[castle]);
 const equal=room({...r,cells:cells(c(0,0,'open_plains',3),c(1,0,'open_plains',3))});
 assert.deepEqual(overviewArtwork(equal,pos).pois,[]);
 assert.deepEqual(overviewArtwork(equal,pos,{observerBoost:1}).pois,[castle]);
});
test('a bridge deck reaches beyond both rails even when the far bank is not visible',()=>{
 const deck={kind:'road',visibilityKey:'road:1:0,0_1,0',points:[[0,0],[48.497,0]],width:3};
 const anchor=[24.2485,0];
 const rails=[-1,1].map(side=>({kind:'rail',visibilityKey:deck.visibilityKey+':bridge',crossing:anchor,width:1.1,points:[[13.2485,side*6],[16.2485,side*4],[32.2485,side*4],[35.2485,side*6]]}));
 const mark={kind:'bridge',visibilityKey:deck.visibilityKey+':bridge',x:anchor[0],y:0};
 const r=room({cells:cells(c(0,0,'plain_mixed_forest'),c(1,0)),routes:[deck,...rails],marks:[mark]});
 const a=overviewArtwork(r,pos);
 assert.deepEqual(a.cells.map(c=>c.q),[0]);
 assert.equal(a.routes.filter(r=>r.kind==='rail').length,2);
 const end=Math.max(...a.routes.filter(r=>r.kind==='road').flatMap(r=>r.points.map(p=>p[0])));
 assert.ok(end>35.2485&&end<40,'road goes beyond far end of rails without showing the full path');
});

test('a local bank reveals only its wet tile, not the next lake cell or its contents',()=>{
 const a=c(0,0,'plain_mixed_forest'),b={...c(1,0),water:'lake'},d={...c(2,0),water:'lake'},land=c(3,0);
 const map=cells(a,b,d,land);
 const r=room({cells:map,routes:shoreRoutes(map),pois:new Map([['1,0',[{q:1,r:0,visibilityKey:'poi:lake-secret',discovery:'interaction',label:'secret'}]]])});
 const art=overviewArtwork(r,pos);
 assert.deepEqual(art.cells.map(x=>x.q),[0,1]);
 assert.equal(art.routes.filter(x=>x.kind==='shore').length,1);
 assert.equal(art.pois.length,0);
 assert.equal(art.areas.some(([coord])=>coord==='1,0'),false,'a lake tile added by its bank does not become an observation source');
 const hidden=overviewArtwork({...r,visibilityOverrides:{'hex:1,0':'hide'}},pos);
 assert.deepEqual(hidden.cells.map(x=>x.q),[0]);
 const hiddenBank=overviewArtwork({...r,visibilityOverrides:{'shore:0,0_1,0':'hide'}},pos);
 assert.deepEqual(hiddenBank.cells.map(x=>x.q),[0]);
});

test('remembered river at one visible bank survives, but a new frontier is still hidden',()=>{
 const a=c(0,0),b=c(1,0),hidden=c(0,1);
 const edge=(x,y)=>{const e=getHexEdgesAsVertexPairs(x).find(e=>e.neighborHex.q===y.q&&e.neighborHex.r===y.r);
   return route('river','river:1:'+e.edgeKey.replaceAll('.','d').replaceAll('|','_'),[e.from,e.to].map(p=>p.key.split(',').map(Number)));};
 const known=edge(a,hidden),unknown=edge(b,c(1,1));
 const ids=new Set([known.visibilityKey]);
 assert.deepEqual(interiorWaterArtwork([a,b],[known,unknown],{},null,ids),[known]);
 assert.deepEqual(interiorWaterArtwork([b],[known],{},null,ids),[]);
 assert.deepEqual(interiorWaterArtwork([a,b],[known],{[known.visibilityKey]:'hide'},null,ids),[]);
 const local={pois:[],marks:[],routes:[],local:false};
 const snapshot={cells:{},areas:{'0,0':{pois:[],marks:[],routes:[known]}}};
 const partial=rememberOverviewArtwork(snapshot,{cells:[a,b],areas:[['0,0',local],['1,0',local]]},{});
 assert.deepEqual(partial.areas['0,0'].routes,[known],'remote terrain sight alone cannot erase a previously observed far bank');
 const arrow={...known,kind:'river-arrow'};
 const withArrow={cells:{},areas:{'0,0':{pois:[],marks:[],routes:[known,arrow]}}};
 const current=rememberOverviewArtwork(withArrow,{cells:[a,b,hidden],areas:[['0,0',{...local,routes:[known]}],['1,0',local],['0,1',local]]},{});
 assert.ok(current.areas['0,0'].routes.includes(arrow),'remote river sight does not erase the previously seen flow arrow');
 const full=rememberOverviewArtwork(snapshot,{cells:[a,b,hidden],areas:[['0,0',local],['1,0',local],['0,1',local]]},{});
 assert.deepEqual(full.areas['0,0'].routes,[],'if both sides were inspected and the river is gone, update memory');
});
